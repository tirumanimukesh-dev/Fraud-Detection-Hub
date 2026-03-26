import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { alertsTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";

const router: IRouter = Router();

router.get("/", async (req, res) => {
  try {
    const { severity, status } = req.query as Record<string, string>;
    const conditions = [];
    if (severity && severity !== "all") {
      conditions.push(eq(alertsTable.severity, severity as "low" | "medium" | "high" | "critical"));
    }
    if (status && status !== "all") {
      conditions.push(eq(alertsTable.status, status as "open" | "investigating" | "resolved" | "dismissed"));
    }
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const alerts = await db
      .select()
      .from(alertsTable)
      .where(where)
      .orderBy(sql`${alertsTable.timestamp} DESC`);
    res.json(alerts.map((a) => ({ ...a, timestamp: a.timestamp.toISOString() })));
  } catch (err) {
    req.log.error({ err }, "Error fetching alerts");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/:id/status", async (req, res) => {
  try {
    const { status } = req.body as { status: "open" | "investigating" | "resolved" | "dismissed" };
    const [updated] = await db
      .update(alertsTable)
      .set({ status })
      .where(eq(alertsTable.id, req.params.id))
      .returning();
    if (!updated) return res.status(404).json({ error: "Alert not found" });
    res.json({ ...updated, timestamp: updated.timestamp.toISOString() });
  } catch (err) {
    req.log.error({ err }, "Error updating alert status");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
