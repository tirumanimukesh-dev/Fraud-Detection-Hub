import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { casesTable } from "@workspace/db";
import { sql } from "drizzle-orm";

const router: IRouter = Router();

router.get("/", async (req, res) => {
  try {
    const cases = await db
      .select()
      .from(casesTable)
      .orderBy(sql`${casesTable.createdAt} DESC`);
    res.json(
      cases.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      }))
    );
  } catch (err) {
    req.log.error({ err }, "Error fetching cases");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
