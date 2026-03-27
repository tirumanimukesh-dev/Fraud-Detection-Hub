# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   ├── api-server/         # Express API server
│   └── fraud-dashboard/    # React + Vite fraud detection dashboard
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts (single workspace package)
│   └── src/                # Individual .ts scripts
├── pnpm-workspace.yaml     # pnpm workspace
├── tsconfig.base.json      # Shared TS options
├── tsconfig.json           # Root TS project references
└── package.json            # Root package with hoisted devDeps
```

## Fraud Detection Dashboard Features

The main artifact (`artifacts/fraud-dashboard`) is a full-featured banking fraud detection dashboard with:

### Pages
- **Dashboard** (`/`) — KPI cards, recent alerts timeline, network graph link
- **Transactions** (`/transactions`) — Filterable table with risk scores, status/risk badges
- **Fund Flow** (`/fund-flow`) — Interactive Cytoscape.js graph of money flows
- **Alerts** (`/alerts`) — Alert cards with Resolve/Dismiss actions
- **Cases** (`/cases`) — Fraud investigation case management
- **Customers** (`/customers`) — Customer risk profiles
- **Reports** (`/reports`) — Monthly trend charts, category breakdown, country risk table

### Design
- Dark mode professional UI (navy/teal/red color scheme)
- Responsive Tailwind CSS
- Framer Motion animations
- Cytoscape.js for interactive network graph
- Recharts for data visualization
- Lucide React icons

## API Endpoints (all at `/api` base)

- `GET /api/dashboard/kpis` — KPI metrics
- `GET /api/dashboard/recent-alerts` — Recent alerts (6 latest)
- `GET /api/transactions` — Paginated, filterable transaction list
- `GET /api/transactions/:id` — Transaction detail
- `GET /api/alerts` — Alert list with severity/status filters
- `PATCH /api/alerts/:id/status` — Update alert status
- `GET /api/cases` — Fraud investigation cases
- `GET /api/customers` — Customer list with risk filter
- `GET /api/fund-flow/graph` — Cytoscape graph data
- `GET /api/reports/summary` — Monthly trends, categories, countries

## Database Schema

Tables: `customers`, `transactions`, `alerts`, `cases`

Seed data: Run `pnpm --filter @workspace/scripts run seed-fraud-data`

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`. The root `tsconfig.json` lists all packages as project references.

- **Always typecheck from the root** — run `pnpm run typecheck`
- **`emitDeclarationOnly`** — only emit `.d.ts` files during typecheck

## Root Scripts

- `pnpm run build` — runs `typecheck` first, then recursively runs `build` in all packages
- `pnpm run typecheck` — runs `tsc --build --emitDeclarationOnly`

## Packages

### `artifacts/api-server` (`@workspace/api-server`)

Express 5 API server with all fraud detection routes.

### `artifacts/fraud-dashboard` (`@workspace/fraud-dashboard`)

React + Vite SPA for the fraud detection dashboard. Key dependencies:
- `cytoscape` + `@types/cytoscape` — fund flow graph
- `recharts` — trend/category charts  
- `lucide-react` — icons
- `framer-motion` — animations
- `date-fns` — date formatting
- `clsx` + `tailwind-merge` — conditional class utilities
- `@workspace/api-client-react` — generated React Query hooks

### `lib/db` (`@workspace/db`)

Database layer using Drizzle ORM with PostgreSQL. Schema includes customers, transactions, alerts, and cases tables with enums for statuses and risk levels.
