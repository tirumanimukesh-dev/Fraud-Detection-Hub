import { useState } from "react";
import { useGetTransactions, TransactionStatus, TransactionRiskLevel } from "@workspace/api-client-react";
import { AppLayout } from "@/components/layout";
import { LoadingState, ErrorState } from "@/components/ui/loading-state";
import { RiskBadge, TxStatusBadge } from "@/components/status-badges";
import { format } from "date-fns";
import { Search, Filter, Eye } from "lucide-react";
import { motion } from "framer-motion";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: string[]) {
  return twMerge(clsx(inputs));
}

export default function TransactionsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<TransactionStatus | "all">("all");
  const [riskLevel, setRiskLevel] = useState<TransactionRiskLevel | "all">("all");
  const [search, setSearch] = useState("");

  const { data, isLoading, error } = useGetTransactions({
    page,
    limit: 15,
    ...(status !== "all" && { status }),
    ...(riskLevel !== "all" && { riskLevel }),
    ...(search && { search })
  });

  return (
    <AppLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold text-foreground mb-2">Transactions Directory</h1>
        <p className="text-muted-foreground">Review and analyze all system transactions with real-time risk scoring.</p>
      </div>

      <div className="glass-card rounded-2xl border border-white/5 overflow-hidden flex flex-col mb-8">
        {/* Filters */}
        <div className="p-4 border-b border-white/5 bg-white/[0.02] flex flex-col md:flex-row gap-4 justify-between items-center">
          <div className="flex-1 w-full relative group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
            <input
              type="text"
              placeholder="Search by ID, Account, or Amount..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full max-w-md bg-background/50 border border-border focus:border-primary/50 focus:ring-1 focus:ring-primary/50 rounded-lg py-2 pl-9 pr-4 text-sm text-foreground placeholder:text-muted-foreground transition-all outline-none"
            />
          </div>
          
          <div className="flex gap-3 w-full md:w-auto">
            <div className="relative">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TransactionStatus | "all")}
                className="appearance-none bg-background/50 border border-border focus:border-primary/50 rounded-lg py-2 pl-4 pr-10 text-sm text-foreground outline-none cursor-pointer"
              >
                <option value="all">All Statuses</option>
                {Object.values(TransactionStatus).map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <Filter className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            </div>
            
            <div className="relative">
              <select
                value={riskLevel}
                onChange={(e) => setRiskLevel(e.target.value as TransactionRiskLevel | "all")}
                className="appearance-none bg-background/50 border border-border focus:border-primary/50 rounded-lg py-2 pl-4 pr-10 text-sm text-foreground outline-none cursor-pointer"
              >
                <option value="all">All Risks</option>
                {Object.values(TransactionRiskLevel).map(r => <option key={r} value={r}>{r}</option>)}
              </select>
              <Filter className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {isLoading ? (
            <LoadingState />
          ) : error ? (
            <ErrorState error={error as Error} />
          ) : !data || data.data.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground flex flex-col items-center">
              <Search className="w-12 h-12 mb-4 opacity-20" />
              <p>No transactions found matching your criteria.</p>
            </div>
          ) : (
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-white/[0.02] border-b border-white/5 text-muted-foreground font-semibold">
                <tr>
                  <th className="px-6 py-4">Transaction ID</th>
                  <th className="px-6 py-4">Amount</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Risk Level</th>
                  <th className="px-6 py-4">Score</th>
                  <th className="px-6 py-4">Timestamp</th>
                  <th className="px-6 py-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.data.map((tx, i) => (
                  <motion.tr 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    key={tx.id} 
                    className="hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="px-6 py-4 font-mono text-xs text-foreground/80">{tx.txHash.substring(0, 16)}...</td>
                    <td className="px-6 py-4 font-semibold text-foreground">
                      {new Intl.NumberFormat('en-US', { style: 'currency', currency: tx.currency }).format(tx.amount)}
                    </td>
                    <td className="px-6 py-4">
                      <TxStatusBadge status={tx.status} />
                    </td>
                    <td className="px-6 py-4">
                      <RiskBadge level={tx.riskLevel} />
                    </td>
                    <td className="px-6 py-4">
                      <div className="w-24 bg-background/50 rounded-full h-2 overflow-hidden border border-border">
                        <div 
                          className={cn(
                            "h-full rounded-full",
                            tx.riskScore > 75 ? "bg-destructive box-glow" : 
                            tx.riskScore > 50 ? "bg-orange-500" : 
                            tx.riskScore > 25 ? "bg-warning" : "bg-success"
                          )} 
                          style={{ width: `${tx.riskScore}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {format(new Date(tx.timestamp), 'MMM d, yyyy HH:mm')}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button className="p-2 rounded-lg hover:bg-white/10 text-muted-foreground hover:text-primary transition-colors inline-flex">
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {data && data.total > 0 && (
          <div className="p-4 border-t border-white/5 flex items-center justify-between bg-white/[0.01]">
            <span className="text-sm text-muted-foreground">
              Showing <span className="font-semibold text-foreground">{(page - 1) * 15 + 1}</span> to <span className="font-semibold text-foreground">{Math.min(page * 15, data.total)}</span> of <span className="font-semibold text-foreground">{data.total}</span>
            </span>
            <div className="flex gap-2">
              <button 
                disabled={page === 1}
                onClick={() => setPage(p => p - 1)}
                className="px-4 py-2 rounded-lg bg-background border border-border text-foreground hover:bg-white/5 disabled:opacity-50 transition-colors text-sm font-medium"
              >
                Previous
              </button>
              <button 
                disabled={page * 15 >= data.total}
                onClick={() => setPage(p => p + 1)}
                className="px-4 py-2 rounded-lg bg-background border border-border text-foreground hover:bg-white/5 disabled:opacity-50 transition-colors text-sm font-medium"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
