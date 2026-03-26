import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { customersTable } from "@workspace/db";
import { eq, and, or, ilike, sql } from "drizzle-orm";

const router: IRouter = Router();

router.get("/", async (req, res) => {
  try {
    const { search, riskLevel } = req.query as Record<string, string>;
    const conditions = [];
    if (riskLevel && riskLevel !== "all") {
      conditions.push(eq(customersTable.riskLevel, riskLevel as "low" | "medium" | "high" | "critical"));
    }
    if (search) {
      conditions.push(
        or(
          ilike(customersTable.name, `%${search}%`),
          ilike(customersTable.email, `%${search}%`),
          ilike(customersTable.accountNumber, `%${search}%`)
        )
      );
    }
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const customers = await db
      .select()
      .from(customersTable)
      .where(where)
      .orderBy(sql`${customersTable.riskScore} DESC`);
    res.json(
      customers.map((c) => ({
        ...c,
        joinedAt: c.joinedAt.toISOString(),
      }))
    );
  } catch (err) {
    req.log.error({ err }, "Error fetching customers");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
