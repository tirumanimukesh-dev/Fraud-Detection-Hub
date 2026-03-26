import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { transactionsTable } from "@workspace/db";
import { eq, and, or, ilike, sql, count } from "drizzle-orm";

const router: IRouter = Router();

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
    const [{ total }] = await db
      .select({ total: count() })
      .from(transactionsTable)
      .where(where);

    const data = await db
      .select()
      .from(transactionsTable)
      .where(where)
      .orderBy(sql`${transactionsTable.timestamp} DESC`)
      .limit(limitNum)
      .offset(offset);

    res.json({
      data: data.map((t) => ({ ...t, timestamp: t.timestamp.toISOString() })),
      total,
      page: pageNum,
      limit: limitNum,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching transactions");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const [tx] = await db
      .select()
      .from(transactionsTable)
      .where(eq(transactionsTable.id, req.params.id));
    if (!tx) return res.status(404).json({ error: "Transaction not found" });
    res.json({ ...tx, timestamp: tx.timestamp.toISOString() });
  } catch (err) {
    req.log.error({ err }, "Error fetching transaction");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
