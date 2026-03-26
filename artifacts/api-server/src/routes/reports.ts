import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { transactionsTable } from "@workspace/db";
import { sql, count, sum } from "drizzle-orm";

const router: IRouter = Router();

router.get("/summary", async (req, res) => {
  try {
    const monthlyRaw = await db
      .select({
        month: sql<string>`TO_CHAR(${transactionsTable.timestamp}, 'Mon YYYY')`,
        monthOrder: sql<string>`TO_CHAR(${transactionsTable.timestamp}, 'YYYY-MM')`,
        status: transactionsTable.status,
        count: count(),
        amount: sum(transactionsTable.amount),
      })
      .from(transactionsTable)
      .groupBy(
        sql`TO_CHAR(${transactionsTable.timestamp}, 'Mon YYYY')`,
        sql`TO_CHAR(${transactionsTable.timestamp}, 'YYYY-MM')`,
        transactionsTable.status
      )
      .orderBy(sql`TO_CHAR(${transactionsTable.timestamp}, 'YYYY-MM')`);

    const monthlyMap = new Map<string, { month: string; flagged: number; cleared: number; amount: number }>();
    for (const row of monthlyRaw) {
      const key = row.month;
      if (!monthlyMap.has(key)) {
        monthlyMap.set(key, { month: key, flagged: 0, cleared: 0, amount: 0 });
      }
      const entry = monthlyMap.get(key)!;
      if (row.status === "flagged") entry.flagged += row.count;
      if (row.status === "cleared") entry.cleared += row.count;
      entry.amount += parseFloat((row.amount ?? 0).toString());
    }

    const countryRaw = await db
      .select({
        country: transactionsTable.country,
        count: count(),
        amount: sum(transactionsTable.amount),
      })
      .from(transactionsTable)
      .groupBy(transactionsTable.country)
      .orderBy(sql`COUNT(*) DESC`)
      .limit(10);

    const channelRaw = await db
      .select({
        channel: transactionsTable.channel,
        count: count(),
      })
      .from(transactionsTable)
      .groupBy(transactionsTable.channel);

    const totalTx = channelRaw.reduce((acc, r) => acc + r.count, 0);
    const fraudByCategory = channelRaw.map((r) => ({
      category: r.channel,
      count: r.count,
      percentage: totalTx > 0 ? parseFloat(((r.count / totalTx) * 100).toFixed(1)) : 0,
    }));

    res.json({
      monthlyFraudTrend: Array.from(monthlyMap.values()),
      fraudByCategory,
      topRiskyCountries: countryRaw.map((r) => ({
        country: r.country,
        count: r.count,
        amount: parseFloat((r.amount ?? 0).toString()),
      })),
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching reports summary");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
