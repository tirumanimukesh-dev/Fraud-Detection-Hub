import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { transactionsTable, alertsTable, customersTable } from "@workspace/db";
import { eq, and, or, ilike, sql, count } from "drizzle-orm";

const router: IRouter = Router();

// ── Multi-factor risk engine ──────────────────────────────────────────────────

interface RiskFactors {
  amount: number;
  currency: string;
  description: string;
  country: string;
  channel: string;
  timestamp?: string;
  fromAccount: string;
  toAccount: string;
}

interface RiskResult {
  score: number;
  level: "low" | "medium" | "high" | "critical";
  status: "flagged" | "cleared" | "blocked" | "pending";
  flags: string[];
}

const HIGH_RISK_COUNTRIES = new Set(["IR", "KP", "SY", "CU", "SD", "YE", "LY", "SO", "MM", "AF"]);
const HIGH_RISK_CHANNELS  = new Set(["crypto", "bitcoin", "anonymous", "cash", "hawala", "dark"]);
const ROUND_AMOUNTS = [1000, 2000, 5000, 10000, 25000, 50000, 100000, 500000];

function computeRisk(f: RiskFactors): RiskResult {
  let score = 0;
  const flags: string[] = [];

  // Factor 1: Amount tiers
  if (f.amount > 500000)     { score += 60; flags.push("Extremely large transfer (>$500K)"); }
  else if (f.amount > 100000){ score += 50; flags.push("Very large transfer (>$100K)"); }
  else if (f.amount > 50000) { score += 40; flags.push("Large transfer (>$50K)"); }
  else if (f.amount > 10000) { score += 28; flags.push("Elevated transfer amount (>$10K)"); }
  else if (f.amount > 1000)  { score += 15; flags.push("Amount exceeds $1,000 threshold"); }
  else if (f.amount > 500)   { score += 5; }

  // Factor 2: Round number suspicion
  if (ROUND_AMOUNTS.includes(f.amount) || (f.amount > 1000 && f.amount % 1000 === 0)) {
    score += 8;
    flags.push("Suspiciously round amount");
  }

  // Factor 3: High-risk country
  const country = (f.country || "").toUpperCase().slice(0, 2);
  if (country && HIGH_RISK_COUNTRIES.has(country)) {
    score += 25;
    flags.push(`High-risk country: ${country}`);
  }

  // Factor 4: Suspicious channel
  const ch = (f.channel || "").toLowerCase();
  for (const hrc of HIGH_RISK_CHANNELS) {
    if (ch.includes(hrc)) { score += 20; flags.push(`High-risk channel: ${f.channel}`); break; }
  }

  // Factor 5: Off-hours transaction
  if (f.timestamp) {
    const hour = new Date(f.timestamp).getHours();
    if (hour >= 1 && hour <= 5) { score += 10; flags.push("Off-hours transaction (1–5 AM)"); }
  }

  // Factor 6: Suspicious keywords in description
  const desc = (f.description || "").toLowerCase();
  const suspiciousWords = ["urgent", "secret", "private", "offshore", "tax", "avoid", "gift", "lottery", "prize", "investment"];
  for (const word of suspiciousWords) {
    if (desc.includes(word)) { score += 8; flags.push(`Suspicious keyword: "${word}"`); break; }
  }

  // Factor 7: Same sender & receiver (potential layering)
  if (f.fromAccount && f.toAccount && f.fromAccount === f.toAccount) {
    score += 30;
    flags.push("Self-transfer detected (potential layering)");
  }

  // Factor 8: Non-USD high-value
  if (f.currency && f.currency.toUpperCase() !== "USD" && f.amount > 5000) {
    score += 5;
    flags.push(`Foreign currency transfer (${f.currency.toUpperCase()})`);
  }

  // Add jitter for realism
  score += Math.random() * 8;
  score = Math.min(99, Math.max(0, parseFloat(score.toFixed(1))));

  const level: RiskResult["level"] =
    score >= 80 ? "critical" :
    score >= 60 ? "high" :
    score >= 35 ? "medium" : "low";

  const status: RiskResult["status"] =
    score >= 80 ? "blocked" :
    score >= 60 ? "flagged" :
    f.amount > 1000 ? "flagged" : "cleared";

  if (flags.length === 0) flags.push("No significant risk factors detected");

  return { score, level, status, flags };
}

// ── CSV import ────────────────────────────────────────────────────────────────

router.post("/import-csv", async (req, res) => {
  try {
    const { transactions: rows } = req.body as {
      transactions: Array<{
        fromAccount: string;
        toAccount: string;
        amount: number;
        currency?: string;
        description?: string;
        country?: string;
        channel?: string;
        timestamp?: string;
      }>;
    };

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: "No transactions provided" });
    }

    const savedTxns = [];
    const alerts = [];
    const nodeMap = new Map<string, {
      id: string; label: string; type: string;
      riskLevel: string; totalAmount: number; txCount: number;
    }>();
    const edges = [];

    // Velocity tracking (multiple transactions from same account → extra risk)
    const senderFreq = new Map<string, number>();
    for (const r of rows) senderFreq.set(r.fromAccount, (senderFreq.get(r.fromAccount) ?? 0) + 1);

    for (const row of rows) {
      const amount      = Math.abs(Number(row.amount) || 0);
      const fromAcc     = String(row.fromAccount || "UNKNOWN").trim();
      const toAcc       = String(row.toAccount   || "UNKNOWN").trim();
      const currency    = (row.currency || "USD").toUpperCase().slice(0, 3);
      const description = row.description || "";
      const country     = row.country || "";
      const channel     = row.channel || "CSV Import";
      const timestamp   = row.timestamp || "";

      // Velocity bonus
      let risk = computeRisk({ amount, currency, description, country, channel, timestamp, fromAccount: fromAcc, toAccount: toAcc });
      const freq = senderFreq.get(fromAcc) ?? 1;
      if (freq >= 5) {
        risk.score = Math.min(99, risk.score + 12);
        risk.flags.push(`High transaction velocity (${freq} from same account)`);
      } else if (freq >= 3) {
        risk.score = Math.min(99, risk.score + 6);
        risk.flags.push(`Elevated transaction frequency (${freq} from same account)`);
      }
      // Re-derive level/status after velocity adjustment
      risk.level =
        risk.score >= 80 ? "critical" :
        risk.score >= 60 ? "high" :
        risk.score >= 35 ? "medium" : "low";
      risk.status =
        risk.score >= 80 ? "blocked" :
        risk.score >= 60 ? "flagged" :
        amount > 1000 ? "flagged" : "cleared";

      const id     = `CSV-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const txTime = timestamp ? new Date(timestamp) : new Date();

      // Upsert customer stubs
      const fromCustId = `CUST-${fromAcc.replace(/[^a-zA-Z0-9]/g, "").slice(0, 10).toUpperCase()}`;
      const toCustId   = `CUST-${toAcc.replace(/[^a-zA-Z0-9]/g, "").slice(0, 10).toUpperCase()}`;

      for (const [custId, acc] of [[fromCustId, fromAcc], [toCustId, toAcc]] as [string, string][]) {
        const existing = await db.select({ id: customersTable.id })
          .from(customersTable).where(eq(customersTable.id, custId)).limit(1);
        if (existing.length === 0) {
          await db.insert(customersTable).values({
            id: custId, name: `Acct ${acc.slice(-8)}`,
            email: `csv.${acc.replace(/[^a-zA-Z0-9]/g, "").slice(-8).toLowerCase()}@imported.local`,
            accountNumber: acc, riskLevel: risk.level, riskScore: risk.score,
            status: risk.level === "critical" ? "blocked" : "active",
            totalTransactions: 1, flaggedTransactions: risk.status !== "cleared" ? 1 : 0,
            country, joinedAt: new Date(),
          }).onConflictDoNothing();
        }
      }

      await db.insert(transactionsTable).values({
        id, txHash: `0x${Array(64).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join("")}`,
        fromAccount: fromAcc, toAccount: toAcc,
        fromCustomerId: fromCustId, toCustomerId: toCustId,
        amount, currency, status: risk.status, riskLevel: risk.level,
        riskScore: risk.score, description: description || "CSV import",
        timestamp: txTime, country, channel,
      });

      const saved = {
        id, txHash: id, fromAccount: fromAcc, toAccount: toAcc,
        fromCustomerId: fromCustId, toCustomerId: toCustId,
        amount, currency, status: risk.status, riskLevel: risk.level,
        riskScore: risk.score, description, timestamp: txTime.toISOString(),
        country, channel, riskFlags: risk.flags,
      };
      savedTxns.push(saved);

      // Generate alert if flagged or high-risk
      if (risk.status !== "cleared") {
        const alertId = `ALT-CSV-${id}`;
        const severity = risk.level === "critical" ? "critical" :
                         risk.level === "high"     ? "high"     :
                         risk.level === "medium"   ? "medium"   : "low";
        const title =
          risk.score >= 80 ? "Critical fraud risk — transaction blocked" :
          risk.score >= 60 ? "High-risk transaction flagged for review" :
          amount > 50000   ? "Large-value transfer detected" :
                             "Suspicious transaction — exceeds $1,000 threshold";

        await db.insert(alertsTable).values({
          id: alertId, title,
          description: `$${amount.toFixed(2)} ${currency} from ${fromAcc} → ${toAcc}. Score: ${risk.score.toFixed(0)}/100. Flags: ${risk.flags.slice(0, 2).join("; ")}`,
          severity, status: "open",
          transactionId: id, customerId: fromCustId,
          timestamp: new Date(),
          ruleTriggered: risk.flags[0] ?? "CSV Risk Rule",
        });

        alerts.push({
          id: alertId, title, severity, amount, currency,
          fromAccount: fromAcc, toAccount: toAcc,
          riskScore: risk.score, riskFlags: risk.flags,
          transactionId: id, description,
        });
      }

      // Build graph nodes & edges
      const fromNodeId = `n-${fromCustId}`;
      const toNodeId   = `n-${toCustId}`;
      const nodeSize   = Math.max(24, Math.min(60, 24 + (amount / 10000) * 5));

      if (!nodeMap.has(fromNodeId)) {
        nodeMap.set(fromNodeId, { id: fromNodeId, label: fromAcc.slice(0, 14),
          type: risk.level === "critical" ? "flagged" : "account",
          riskLevel: risk.level, totalAmount: amount, txCount: 1 });
      } else {
        const n = nodeMap.get(fromNodeId)!;
        n.totalAmount += amount; n.txCount++;
        if (risk.score > 60) n.riskLevel = risk.level;
      }

      if (!nodeMap.has(toNodeId)) {
        nodeMap.set(toNodeId, { id: toNodeId, label: toAcc.slice(0, 14),
          type: risk.status === "blocked" ? "flagged" : "merchant",
          riskLevel: risk.level, totalAmount: amount, txCount: 1 });
      } else {
        const n = nodeMap.get(toNodeId)!;
        n.totalAmount += amount; n.txCount++;
      }

      edges.push({
        id: `e-${id}`, source: fromNodeId, target: toNodeId,
        amount, currency, timestamp: txTime.toISOString(),
        status: risk.status === "cleared" ? "normal" : risk.status === "blocked" ? "blocked" : "flagged",
        riskScore: risk.score, size: nodeSize,
      });
    }

    res.json({
      imported: savedTxns.length,
      alerts,
      graphData: { nodes: Array.from(nodeMap.values()), edges },
      transactions: savedTxns,
      summary: {
        total: savedTxns.length,
        blocked: savedTxns.filter(t => t.status === "blocked").length,
        flagged: savedTxns.filter(t => t.status === "flagged").length,
        cleared: savedTxns.filter(t => t.status === "cleared").length,
        totalValue: savedTxns.reduce((s, t) => s + t.amount, 0),
        avgRiskScore: savedTxns.reduce((s, t) => s + t.riskScore, 0) / savedTxns.length,
      },
    });
  } catch (err) {
    req.log.error({ err }, "Error importing CSV transactions");
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── List transactions ─────────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  try {
    const { status, riskLevel, search, page = "1", limit = "20" } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit)));
    const offset = (pageNum - 1) * limitNum;

    const conditions = [];
    if (status && status !== "all")
      conditions.push(eq(transactionsTable.status, status as "flagged" | "cleared" | "blocked" | "pending"));
    if (riskLevel && riskLevel !== "all")
      conditions.push(eq(transactionsTable.riskLevel, riskLevel as "low" | "medium" | "high" | "critical"));
    if (search) {
      conditions.push(or(
        ilike(transactionsTable.txHash, `%${search}%`),
        ilike(transactionsTable.fromAccount, `%${search}%`),
        ilike(transactionsTable.toAccount, `%${search}%`),
        ilike(transactionsTable.description, `%${search}%`),
      ));
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const [{ total }] = await db.select({ total: count() }).from(transactionsTable).where(where);
    const data = await db.select().from(transactionsTable)
      .where(where).orderBy(sql`${transactionsTable.timestamp} DESC`)
      .limit(limitNum).offset(offset);

    res.json({
      data: data.map(t => ({ ...t, timestamp: t.timestamp.toISOString() })),
      total, page: pageNum, limit: limitNum,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching transactions");
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Single transaction ────────────────────────────────────────────────────────

router.get("/:id", async (req, res) => {
  try {
    const [tx] = await db.select().from(transactionsTable)
      .where(eq(transactionsTable.id, req.params.id));
    if (!tx) return res.status(404).json({ error: "Transaction not found" });
    res.json({ ...tx, timestamp: tx.timestamp.toISOString() });
  } catch (err) {
    req.log.error({ err }, "Error fetching transaction");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
