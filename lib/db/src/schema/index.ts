import { pgTable, text, serial, real, integer, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const transactionStatusEnum = pgEnum("transaction_status", ["flagged", "cleared", "blocked", "pending"]);
export const riskLevelEnum = pgEnum("risk_level", ["low", "medium", "high", "critical"]);
export const alertStatusEnum = pgEnum("alert_status", ["open", "investigating", "resolved", "dismissed"]);
export const alertSeverityEnum = pgEnum("alert_severity", ["low", "medium", "high", "critical"]);
export const caseStatusEnum = pgEnum("case_status", ["open", "investigating", "pending_review", "closed", "escalated"]);
export const customerStatusEnum = pgEnum("customer_status", ["active", "suspended", "blocked", "under_review"]);

export const customersTable = pgTable("customers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  accountNumber: text("account_number").notNull(),
  riskLevel: riskLevelEnum("risk_level").notNull().default("low"),
  riskScore: real("risk_score").notNull().default(0),
  status: customerStatusEnum("status").notNull().default("active"),
  totalTransactions: integer("total_transactions").notNull().default(0),
  flaggedTransactions: integer("flagged_transactions").notNull().default(0),
  country: text("country").notNull(),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
});

export const insertCustomerSchema = createInsertSchema(customersTable);
export type InsertCustomer = z.infer<typeof insertCustomerSchema>;
export type Customer = typeof customersTable.$inferSelect;

export const transactionsTable = pgTable("transactions", {
  id: text("id").primaryKey(),
  txHash: text("tx_hash").notNull(),
  fromAccount: text("from_account").notNull(),
  toAccount: text("to_account").notNull(),
  fromCustomerId: text("from_customer_id").notNull(),
  toCustomerId: text("to_customer_id").notNull(),
  amount: real("amount").notNull(),
  currency: text("currency").notNull().default("USD"),
  status: transactionStatusEnum("status").notNull().default("pending"),
  riskLevel: riskLevelEnum("risk_level").notNull().default("low"),
  riskScore: real("risk_score").notNull().default(0),
  description: text("description").notNull().default(""),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
  country: text("country").notNull(),
  channel: text("channel").notNull(),
});

export const insertTransactionSchema = createInsertSchema(transactionsTable);
export type InsertTransaction = z.infer<typeof insertTransactionSchema>;
export type Transaction = typeof transactionsTable.$inferSelect;

export const alertsTable = pgTable("alerts", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  severity: alertSeverityEnum("severity").notNull().default("low"),
  status: alertStatusEnum("status").notNull().default("open"),
  transactionId: text("transaction_id").notNull(),
  customerId: text("customer_id").notNull(),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
  ruleTriggered: text("rule_triggered").notNull(),
});

export const insertAlertSchema = createInsertSchema(alertsTable);
export type InsertAlert = z.infer<typeof insertAlertSchema>;
export type Alert = typeof alertsTable.$inferSelect;

export const casesTable = pgTable("cases", {
  id: text("id").primaryKey(),
  caseNumber: text("case_number").notNull(),
  title: text("title").notNull(),
  status: caseStatusEnum("status").notNull().default("open"),
  priority: riskLevelEnum("priority").notNull().default("medium"),
  assignee: text("assignee").notNull(),
  customerId: text("customer_id").notNull(),
  customerName: text("customer_name").notNull(),
  totalAmount: real("total_amount").notNull().default(0),
  transactionCount: integer("transaction_count").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertCaseSchema = createInsertSchema(casesTable);
export type InsertCase = z.infer<typeof insertCaseSchema>;
export type FraudCase = typeof casesTable.$inferSelect;
