import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { transactionsTable, alertsTable, customersTable } from "@workspace/db";
import { eq, and, or, ilike, sql, count } from "drizzle-orm";

const router: IRouter = Router();

// ── Risk scoring ─────────────────────────────────────────────────────────────

function calcRiskScore(amount: number): number {
  if (amount > 50000) return parseFloat((85 + Math.random() * 15).toFixed(1));
  if (amount > 10000) return parseFloat((65 + Math.random() * 20).toFixed(1));
  if (amount > 1000)  return parseFloat((35 + Math.random() * 30).toFixed(1));
  return parseFloat((Math.random() * 35).toFixed(1));
}

function riskLevel(score: number): "low" | "medium" | "high" | "critical" {
  if (score >= 80) return "critical";
  if (score >= 60) return "high";
  if (score >= 35) return "medium";
  return "low";
}

function txStatus(score: number, amount: number): "flagged" | "cleared" | "blocked" | "pending" {
  if (score >= 80) return "blocked";
  if (score >= 60) return "flagged";
  if (amount > 1000) return "flagged";   // per requirement: amount > 1000 = red
  return "cleared";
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
    const nodeMap = new Map<string, { id: string; label: string; type: string; riskLevel: string; amount: number }>();
    const edges = [];

    for (const row of rows) {
      const amount = Number(row.amount) || 0;
      const score = calcRiskScore(amount);
      const level = riskLevel(score);
      const status = txStatus(score, amount);
      const id = `CSV-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const currency = row.currency?.toUpperCase() || "USD";
      const fromAcc = String(row.fromAccount || "UNKNOWN").trim();
      const toAcc   = String(row.toAccount   || "UNKNOWN").trim();

      // Ensure customer stubs exist (use account as id for CSV imports)
      const fromCustId = `CUST-${fromAcc.replace(/[^a-zA-Z0-9]/g, "").slice(0, 10)}`;
      const toCustId   = `CUST-${toAcc.replace(/[^a-zA-Z0-9]/g, "").slice(0, 10)}`;

      for (const [custId, acc] of [[fromCustId, fromAcc], [toCustId, toAcc]] as [string, string][]) {
        const existing = await db.select({ id: customersTable.id })
          .from(customersTable)
          .where(eq(customersTable.id, custId))
          .limit(1);
        if (existing.length === 0) {
          await db.insert(customersTable).values({
            id: custId,
            name: `CSV Customer ${acc.slice(-6)}`,
            email: `csv.${acc.slice(-6).toLowerCase()}@imported.csv`,
            accountNumber: acc,
            riskLevel: level,
            riskScore: score,
            status: level === "critical" ? "blocked" : "active",
            totalTransactions: 1,
            flaggedTransactions: status !== "cleared" ? 1 : 0,
            country: row.country || "US",
            joinedAt: new Date(),
          }).onConflictDoNothing();
        }
      }

      await db.insert(transactionsTable).values({
        id,
        txHash: `0x${Array(64).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join("")}`,
        fromAccount: fromAcc,
        toAccount: toAcc,
        fromCustomerId: fromCustId,
        toCustomerId: toCustId,
        amount,
        currency,
        status,
        riskLevel: level,
        riskScore: score,
        description: row.description || "CSV import",
        timestamp: row.timestamp ? new Date(row.timestamp) : new Date(),
        country: row.country || "US",
        channel: row.channel || "CSV Import",
      });

      const saved = { id, txHash: id, fromAccount: fromAcc, toAccount: toAcc,
        fromCustomerId: fromCustId, toCustomerId: toCustId,
        amount, currency, status, riskLevel: level, riskScore: score,
        description: row.description || "CSV import",
        timestamp: (row.timestamp ? new Date(row.timestamp) : new Date()).toISOString(),
        country: row.country || "US", channel: row.channel || "CSV Import" };

      savedTxns.push(saved);

      // Generate alerts for high-risk or amount > 1000
      if (status !== "cleared" || amount > 1000) {
        const alertSeverity = level === "critical" ? "critical"
          : level === "high" ? "high"
          : amount > 1000 ? "medium"
          : "low";

        const alertId = `ALT-CSV-${id}`;
        await db.insert(alertsTable).values({
          id: alertId,
          title: amount > 50000
            ? "Large value transfer detected"
            : amount > 10000
            ? "High-value transaction flagged"
            : "Suspicious transaction — amount exceeds $1,000",
          description: `CSV import: $${amount.toFixed(2)} from ${fromAcc} → ${toAcc}. Risk score: ${score.toFixed(0)}/100.`,
          severity: alertSeverity,
          status: "open",
          transactionId: id,
          customerId: fromCustId,
          timestamp: new Date(),
          ruleTriggered: amount > 50000
            ? "RULE-001: High-value transaction"
            : amount > 10000
            ? "RULE-001: High-value transaction"
            : "RULE-CSV: Amount exceeds $1,000",
        });

        alerts.push({
          id: alertId,
          title: amount > 50000
            ? "Large value transfer detected"
            : amount > 10000
            ? "High-value transaction flagged"
            : "Suspicious transaction — amount exceeds $1,000",
          description: `$${amount.toFixed(2)} from ${fromAcc} → ${toAcc}. Risk score: ${score.toFixed(0)}/100.`,
          severity: alertSeverity,
          amount,
          fromAccount: fromAcc,
          toAccount: toAcc,
          riskScore: score,
          transactionId: id,
        });
      }

      // Build graph nodes + edges
      const fromNodeId = `node-${fromAcc.replace(/[^a-zA-Z0-9]/g, "")}`;
      const toNodeId   = `node-${toAcc.replace(/[^a-zA-Z0-9]/g, "")}`;

      if (!nodeMap.has(fromNodeId)) {
        nodeMap.set(fromNodeId, {
          id: fromNodeId, label: fromAcc.slice(0, 12),
          type: level === "critical" ? "flagged" : "account",
          riskLevel: level, amount,
        });
      } else {
        // upgrade risk if higher
        const existing = nodeMap.get(fromNodeId)!;
        if (score > existing.amount) existing.riskLevel = level;
      }

      if (!nodeMap.has(toNodeId)) {
        nodeMap.set(toNodeId, {
          id: toNodeId, label: toAcc.slice(0, 12),
          type: status === "blocked" ? "flagged" : "merchant",
          riskLevel: level, amount,
        });
      }

      edges.push({
        id: `edge-${id}`,
        source: fromNodeId,
        target: toNodeId,
        amount,
        timestamp: (row.timestamp ? new Date(row.timestamp) : new Date()).toISOString(),
        status: status === "cleared" ? "normal" : status === "blocked" ? "blocked" : "flagged",
      });
    }

    res.json({
      imported: savedTxns.length,
      alerts,
      graphData: { nodes: Array.from(nodeMap.values()), edges },
      transactions: savedTxns,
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
    if (status && status !== "all") {
      conditions.push(eq(transactionsTable.status, status as "flagged" | "cleared" | "blocked" | "pending"));
    }
    if (riskLevel && riskLevel !== "all") {
      conditions.push(eq(transactionsTable.riskLevel, riskLevel as "low" | "medium" | "high" | "critical"));
    }
    if (search) {
      conditions.push(
        or(
          ilike(transactionsTable.txHash, `%${search}%`),
          ilike(transactionsTable.fromAccount, `%${search}%`),
          ilike(transactionsTable.toAccount, `%${search}%`),
          ilike(transactionsTable.description, `%${search}%`)
        )
      );
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const [{ total }] = await db.select({ total: count() }).from(transactionsTable).where(where);

    const data = await db.select().from(transactionsTable)
      .where(where)
      .orderBy(sql`${transactionsTable.timestamp} DESC`)
      .limit(limitNum)
      .offset(offset);

    res.json({
      data: data.map((t) => ({ ...t, timestamp: t.timestamp.toISOString() })),
      total, page: pageNum, limit: limitNum,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching transactions");
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Get single transaction ────────────────────────────────────────────────────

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
