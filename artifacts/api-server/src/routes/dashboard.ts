import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { transactionsTable, alertsTable, casesTable } from "@workspace/db";
import { sql, eq, count, sum } from "drizzle-orm";

const router: IRouter = Router();

router.get("/kpis", async (req, res) => {
  try {
    const [txTotal] = await db.select({ count: count() }).from(transactionsTable);
    const [flagged] = await db
      .select({ count: count() })
      .from(transactionsTable)
      .where(eq(transactionsTable.status, "flagged"));
    const [openAlerts] = await db
      .select({ count: count() })
      .from(alertsTable)
      .where(eq(alertsTable.status, "open"));
    const [activeCases] = await db
      .select({ count: count() })
      .from(casesTable)
      .where(sql`${casesTable.status} IN ('open', 'investigating')`);
    const [amountFlagged] = await db
      .select({ total: sum(transactionsTable.amount) })
      .from(transactionsTable)
      .where(eq(transactionsTable.status, "flagged"));

    const total = txTotal?.count ?? 0;
    const flaggedCount = flagged?.count ?? 0;
    const fraudRate = total > 0 ? (flaggedCount / total) * 100 : 0;

    res.json({
      totalTransactions: total,
      totalTransactionsDelta: 12.4,
      flaggedTransactions: flaggedCount,
      flaggedTransactionsDelta: -3.2,
      openAlerts: openAlerts?.count ?? 0,
      openAlertsDelta: 5.1,
      activeCases: activeCases?.count ?? 0,
      activeCasesDelta: -1.0,
      fraudRate: parseFloat(fraudRate.toFixed(2)),
      fraudRateDelta: -0.8,
      totalAmountFlagged: parseFloat((amountFlagged?.total ?? 0).toString()),
      totalAmountFlaggedDelta: 8.3,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching KPIs");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/recent-alerts", async (req, res) => {
  try {
    const alerts = await db
      .select()
      .from(alertsTable)
      .orderBy(sql`${alertsTable.timestamp} DESC`)
      .limit(6);
    res.json(
      alerts.map((a) => ({
        ...a,
        timestamp: a.timestamp.toISOString(),
      }))
    );
  } catch (err) {
    req.log.error({ err }, "Error fetching recent alerts");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
