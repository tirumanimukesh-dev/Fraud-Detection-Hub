import { db, customersTable, transactionsTable, alertsTable, casesTable } from "@workspace/db";
import { sql } from "drizzle-orm";

function randomId() {
  return Math.random().toString(36).slice(2, 10).toUpperCase();
}

function randomDate(daysBack: number) {
  const d = new Date();
  d.setDate(d.getDate() - Math.floor(Math.random() * daysBack));
  d.setHours(Math.floor(Math.random() * 24), Math.floor(Math.random() * 60));
  return d;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const COUNTRIES = ["US", "GB", "NG", "CN", "RU", "BR", "IN", "KE", "UA", "DE", "FR", "MX", "JP", "AU"];
const CHANNELS = ["Online Banking", "Mobile App", "ATM", "Wire Transfer", "POS Terminal", "ACH"];
const FIRST_NAMES = ["James", "Maria", "Chen", "Amara", "Ivan", "Sofia", "Ahmed", "Priya", "Lucas", "Yuki", "Olga", "Kofi", "Emma", "Diego"];
const LAST_NAMES = ["Smith", "Garcia", "Wang", "Osei", "Petrov", "Rossi", "Hassan", "Patel", "Oliveira", "Tanaka", "Ivanova", "Mensah", "Johnson", "Torres"];

async function seed() {
  console.log("Clearing existing data...");
  await db.execute(sql`TRUNCATE TABLE cases, alerts, transactions, customers RESTART IDENTITY CASCADE`);

  console.log("Seeding customers...");
  const customerIds: string[] = [];
  const customerAccounts: string[] = [];

  for (let i = 0; i < 40; i++) {
    const id = `CUST-${randomId()}`;
    const acc = `ACC${String(Math.floor(Math.random() * 9000000000) + 1000000000)}`;
    const riskLevels = ["low", "low", "low", "medium", "medium", "high", "critical"] as const;
    const riskLevel = pick(riskLevels);
    const riskScore = riskLevel === "low" ? Math.random() * 30
      : riskLevel === "medium" ? 30 + Math.random() * 30
      : riskLevel === "high" ? 60 + Math.random() * 20
      : 80 + Math.random() * 20;

    const statuses = riskLevel === "critical"
      ? ["blocked", "under_review"]
      : riskLevel === "high"
      ? ["under_review", "active", "suspended"]
      : ["active", "active", "active"] as const;

    const name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;

    await db.insert(customersTable).values({
      id,
      name,
      email: `${name.toLowerCase().replace(" ", ".")}${i}@email.com`,
      accountNumber: acc,
      riskLevel,
      riskScore: parseFloat(riskScore.toFixed(1)),
      status: pick(statuses as any),
      totalTransactions: Math.floor(Math.random() * 200) + 5,
      flaggedTransactions: riskLevel === "critical" ? Math.floor(Math.random() * 15) + 3
        : riskLevel === "high" ? Math.floor(Math.random() * 8) + 1
        : Math.floor(Math.random() * 3),
      country: pick(COUNTRIES),
      joinedAt: randomDate(1000),
    });

    customerIds.push(id);
    customerAccounts.push(acc);
  }

  console.log("Seeding transactions...");
  const txIds: string[] = [];

  for (let i = 0; i < 120; i++) {
    const id = `TXN-${randomId()}`;
    const fromIdx = Math.floor(Math.random() * customerIds.length);
    let toIdx = Math.floor(Math.random() * customerIds.length);
    while (toIdx === fromIdx) toIdx = Math.floor(Math.random() * customerIds.length);

    const riskLevels = ["low", "low", "medium", "high", "critical"] as const;
    const riskLevel = pick(riskLevels);
    const riskScore = riskLevel === "low" ? Math.random() * 30
      : riskLevel === "medium" ? 30 + Math.random() * 30
      : riskLevel === "high" ? 60 + Math.random() * 20
      : 80 + Math.random() * 20;

    const statuses = riskLevel === "critical"
      ? ["flagged", "blocked"]
      : riskLevel === "high"
      ? ["flagged", "pending"]
      : riskLevel === "medium"
      ? ["cleared", "flagged", "pending"]
      : ["cleared"] as const;

    await db.insert(transactionsTable).values({
      id,
      txHash: `0x${Array(64).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join("")}`,
      fromAccount: customerAccounts[fromIdx],
      toAccount: customerAccounts[toIdx],
      fromCustomerId: customerIds[fromIdx],
      toCustomerId: customerIds[toIdx],
      amount: parseFloat((Math.random() * 95000 + 100).toFixed(2)),
      currency: pick(["USD", "USD", "USD", "EUR", "GBP", "JPY"]),
      status: pick(statuses as any),
      riskLevel,
      riskScore: parseFloat(riskScore.toFixed(1)),
      description: pick([
        "International wire transfer",
        "POS purchase",
        "Online payment",
        "Peer-to-peer transfer",
        "Bill payment",
        "Suspicious rapid transfer",
        "Large cash deposit",
        "Cross-border transaction",
        "Merchant payment",
        "ATM withdrawal",
      ]),
      timestamp: randomDate(90),
      country: pick(COUNTRIES),
      channel: pick(CHANNELS),
    });

    txIds.push(id);
  }

  console.log("Seeding alerts...");
  const rules = [
    "RULE-001: High-value transaction",
    "RULE-002: Rapid succession transfers",
    "RULE-003: Cross-border anomaly",
    "RULE-004: Account velocity exceeded",
    "RULE-005: New payee large transfer",
    "RULE-006: Unusual hour transaction",
    "RULE-007: Geo-location mismatch",
    "RULE-008: Multiple failed attempts",
  ];

  for (let i = 0; i < 60; i++) {
    const severities = ["low", "medium", "high", "critical"] as const;
    const severity = pick(severities);
    const statuses = ["open", "open", "investigating", "resolved", "dismissed"] as const;

    await db.insert(alertsTable).values({
      id: `ALT-${randomId()}`,
      title: pick([
        "Suspicious large transfer detected",
        "Unusual account activity",
        "Multiple rapid transactions",
        "Cross-border transfer anomaly",
        "High-risk customer transaction",
        "Potential money laundering pattern",
        "Account velocity rule triggered",
        "Geo-location mismatch alert",
      ]),
      description: pick([
        "Transaction amount exceeds normal behavior by 3x standard deviation.",
        "Multiple transfers to new payees within 10 minutes.",
        "International transfer to high-risk jurisdiction.",
        "Account activity pattern matches known fraud signature.",
        "Rapid fund movement detected across multiple accounts.",
        "Login from unusual location before large transfer.",
      ]),
      severity,
      status: pick(statuses as any),
      transactionId: pick(txIds),
      customerId: pick(customerIds),
      timestamp: randomDate(30),
      ruleTriggered: pick(rules),
    });
  }

  console.log("Seeding cases...");
  const assignees = ["Alice Chen", "Bob Martinez", "Carol White", "David Kim", "Eve Johnson", "Frank Lee"];
  const caseStatuses = ["open", "investigating", "pending_review", "closed", "escalated"] as const;

  for (let i = 0; i < 25; i++) {
    const custIdx = Math.floor(Math.random() * customerIds.length);
    const custName = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
    const priority = pick(["low", "medium", "high", "critical"] as const);

    await db.insert(casesTable).values({
      id: `CASE-${randomId()}`,
      caseNumber: `FR-2026-${String(1000 + i).padStart(4, "0")}`,
      title: pick([
        "Money laundering investigation",
        "Account takeover fraud",
        "Identity theft case",
        "Organized fraud ring",
        "Synthetic identity fraud",
        "Card not present fraud",
        "Business email compromise",
        "Phishing-linked transfers",
      ]),
      status: pick(caseStatuses as any),
      priority,
      assignee: pick(assignees),
      customerId: customerIds[custIdx],
      customerName: custName,
      totalAmount: parseFloat((Math.random() * 500000 + 10000).toFixed(2)),
      transactionCount: Math.floor(Math.random() * 20) + 2,
      createdAt: randomDate(60),
      updatedAt: randomDate(10),
    });
  }

  console.log("Done! Seeding complete.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
