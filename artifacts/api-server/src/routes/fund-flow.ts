import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { transactionsTable, customersTable } from "@workspace/db";
import { eq, or, sql } from "drizzle-orm";

const router: IRouter = Router();

router.get("/graph", async (req, res) => {
  try {
    const { transactionId, customerId } = req.query as Record<string, string>;

    let transactions;
    if (transactionId) {
      transactions = await db
        .select()
        .from(transactionsTable)
        .where(eq(transactionsTable.id, transactionId))
        .limit(1);
      if (transactions.length > 0) {
        const tx = transactions[0];
        const related = await db
          .select()
          .from(transactionsTable)
          .where(
            or(
              eq(transactionsTable.fromCustomerId, tx.fromCustomerId),
              eq(transactionsTable.toCustomerId, tx.toCustomerId),
              eq(transactionsTable.fromCustomerId, tx.toCustomerId),
              eq(transactionsTable.toCustomerId, tx.fromCustomerId)
            )
          )
          .limit(20);
        transactions = related;
      }
    } else if (customerId) {
      transactions = await db
        .select()
        .from(transactionsTable)
        .where(
          or(
            eq(transactionsTable.fromCustomerId, customerId),
            eq(transactionsTable.toCustomerId, customerId)
          )
        )
        .limit(30);
    } else {
      transactions = await db
        .select()
        .from(transactionsTable)
        .orderBy(sql`${transactionsTable.timestamp} DESC`)
        .limit(30);
    }

    const nodeMap = new Map<string, { id: string; label: string; type: string; riskLevel: string; amount: number }>();
    const edges = [];

    for (const tx of transactions) {
      const fromId = `acc-${tx.fromAccount.replace(/[^a-zA-Z0-9]/g, "")}`;
      const toId = `acc-${tx.toAccount.replace(/[^a-zA-Z0-9]/g, "")}`;

      if (!nodeMap.has(fromId)) {
        nodeMap.set(fromId, {
          id: fromId,
          label: tx.fromAccount.slice(0, 12),
          type: tx.status === "flagged" ? "flagged" : "account",
          riskLevel: tx.riskLevel,
          amount: tx.amount,
        });
      }
      if (!nodeMap.has(toId)) {
        nodeMap.set(toId, {
          id: toId,
          label: tx.toAccount.slice(0, 12),
          type: tx.status === "blocked" ? "flagged" : "merchant",
          riskLevel: tx.riskLevel,
          amount: tx.amount,
        });
      }

      edges.push({
        id: `edge-${tx.id}`,
        source: fromId,
        target: toId,
        amount: tx.amount,
        timestamp: tx.timestamp.toISOString(),
        status: tx.status === "cleared" ? "normal" : tx.status === "blocked" ? "blocked" : "flagged",
      });
    }

    res.json({ nodes: Array.from(nodeMap.values()), edges });
  } catch (err) {
    req.log.error({ err }, "Error fetching fund flow graph");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
