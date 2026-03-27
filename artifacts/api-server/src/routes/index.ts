import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import dashboardRouter from "./dashboard";
import transactionsRouter from "./transactions";
import alertsRouter from "./alerts";
import casesRouter from "./cases";
import customersRouter from "./customers";
import fundFlowRouter from "./fund-flow";
import reportsRouter from "./reports";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/dashboard", dashboardRouter);
router.use("/transactions", transactionsRouter);
router.use("/alerts", alertsRouter);
router.use("/cases", casesRouter);
router.use("/customers", customersRouter);
router.use("/fund-flow", fundFlowRouter);
router.use("/reports", reportsRouter);

export default router;
