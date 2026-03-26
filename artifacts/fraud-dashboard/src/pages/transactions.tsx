import { useState, useRef, useEffect, useCallback } from "react";
import {
  useGetTransactions,
  TransactionStatus,
  TransactionRiskLevel,
  importCsvTransactions,
  type ImportCsvResult,
  type CsvImportAlert,
} from "@workspace/api-client-react";
import { AppLayout } from "@/components/layout";
import { LoadingState, ErrorState } from "@/components/ui/loading-state";
import { RiskBadge, TxStatusBadge } from "@/components/status-badges";
import { format } from "date-fns";
import { Search, Filter, Eye, Upload, X, ShieldAlert, CheckCircle2, AlertTriangle, Ban, Network } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import Papa from "papaparse";
import cytoscape from "cytoscape";
import { useQueryClient } from "@tanstack/react-query";

function cn(...inputs: string[]) {
  return twMerge(clsx(inputs));
}

// ── Severity helpers ──────────────────────────────────────────────────────────

const SEVERITY_CONFIG = {
  critical: { color: "text-red-400", bg: "bg-red-950/60 border-red-800", icon: Ban, label: "CRITICAL" },
  high:     { color: "text-orange-400", bg: "bg-orange-950/60 border-orange-800", icon: AlertTriangle, label: "HIGH" },
  medium:   { color: "text-yellow-400", bg: "bg-yellow-950/60 border-yellow-800", icon: ShieldAlert, label: "MEDIUM" },
  low:      { color: "text-blue-400", bg: "bg-blue-950/60 border-blue-800", icon: CheckCircle2, label: "LOW" },
} as const;

function SeverityIcon({ severity }: { severity: string }) {
  const cfg = SEVERITY_CONFIG[severity as keyof typeof SEVERITY_CONFIG] ?? SEVERITY_CONFIG.low;
  const Icon = cfg.icon;
  return <Icon className={cn("w-4 h-4", cfg.color)} />;
}

// ── Inline Cytoscape graph ────────────────────────────────────────────────────

function CsvGraph({ graphData }: { graphData: ImportCsvResult["graphData"] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<cytoscape.Core | null>(null);

  useEffect(() => {
    if (!containerRef.current || !graphData || graphData.nodes.length === 0) return;
    if (cyRef.current) cyRef.current.destroy();

    const elements = [
      ...graphData.nodes.map(n => ({ data: { id: n.id, label: n.label, type: n.type, riskLevel: n.riskLevel, amount: n.amount } })),
      ...graphData.edges.map(e => ({ data: { id: e.id, source: e.source, target: e.target, label: `$${Number(e.amount).toLocaleString()}`, status: e.status } })),
    ];

    cyRef.current = cytoscape({
      container: containerRef.current,
      elements,
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)", color: "#f8fafc",
            "font-family": "Manrope, sans-serif", "font-size": "11px", "font-weight": "bold",
            "text-valign": "bottom", "text-margin-y": 8,
            "background-color": "#1e293b", "border-width": 2, "border-color": "#00d2ff",
            width: 36, height: 36,
            "text-background-color": "#0f172a", "text-background-opacity": 0.85,
            "text-background-padding": 3, "text-background-shape": "roundrectangle",
          },
        },
        {
          selector: "node[type='merchant']",
          style: { shape: "round-rectangle", "background-color": "#4c1d95", "border-color": "#8b5cf6" },
        },
        {
          selector: "node[riskLevel='critical']",
          style: { "border-color": "#fb3b5a", "background-color": "#4c0519", "border-width": 4 },
        },
        {
          selector: "node[riskLevel='high']",
          style: { "border-color": "#f97316", "background-color": "#431407", "border-width": 3 },
        },
        {
          selector: "node[riskLevel='medium']",
          style: { "border-color": "#f59e0b", "background-color": "#292524", "border-width": 2 },
        },
        {
          selector: "edge",
          style: {
            width: 2, "line-color": "#334155",
            "target-arrow-color": "#334155", "target-arrow-shape": "triangle",
            "curve-style": "bezier", label: "data(label)",
            "font-size": "10px", color: "#94a3b8",
            "text-rotation": "autorotate", "text-margin-y": -10,
          },
        },
        {
          selector: "edge[status='flagged']",
          style: { "line-color": "#f59e0b", "target-arrow-color": "#f59e0b", width: 3, "line-style": "dashed" },
        },
        {
          selector: "edge[status='blocked']",
          style: { "line-color": "#fb3b5a", "target-arrow-color": "#fb3b5a", width: 4 },
        },
      ],
      layout: { name: "cose", padding: 40, nodeRepulsion: () => 5000, idealEdgeLength: () => 120 } as any,
      wheelSensitivity: 0.2,
    });

    return () => { cyRef.current?.destroy(); };
  }, [graphData]);

  const zoomIn  = () => cyRef.current?.zoom(cyRef.current.zoom() * 1.3);
  const zoomOut = () => cyRef.current?.zoom(cyRef.current.zoom() * 0.77);
  const fit     = () => cyRef.current?.fit();

  return (
    <div className="relative w-full h-[340px] bg-[#0a0f1c] rounded-xl overflow-hidden border border-white/10">
      <div ref={containerRef} className="absolute inset-0" />
      <div className="absolute top-3 right-3 flex flex-col gap-1.5 z-10">
        {[{ label: "+", fn: zoomIn }, { label: "−", fn: zoomOut }, { label: "⊡", fn: fit }].map(btn => (
          <button key={btn.label} onClick={btn.fn}
            className="w-7 h-7 flex items-center justify-center bg-card/90 border border-white/10 rounded-lg text-foreground hover:text-primary hover:border-primary/50 transition-colors text-sm font-bold shadow-lg">
            {btn.label}
          </button>
        ))}
      </div>
      {/* Legend */}
      <div className="absolute bottom-3 left-3 z-10 bg-card/90 backdrop-blur border border-white/10 rounded-lg p-3 text-xs space-y-1.5">
        <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full border border-[#00d2ff] bg-[#1e293b]" /><span className="text-foreground/70">Account</span></div>
        <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-[2px] border border-[#8b5cf6] bg-[#4c1d95]" /><span className="text-foreground/70">Merchant</span></div>
        <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full border-2 border-[#fb3b5a] bg-[#4c0519]" /><span className="text-foreground/70">Critical Risk</span></div>
        <div className="flex items-center gap-2 pt-1 border-t border-white/5">
          <div className="w-4 border-t border-dashed border-[#f59e0b]" /><span className="text-foreground/70">Flagged</span>
          <div className="w-4 border-t-2 border-[#fb3b5a] ml-1" /><span className="text-foreground/70">Blocked</span>
        </div>
      </div>
    </div>
  );
}

// ── Alert card ────────────────────────────────────────────────────────────────

function AlertCard({ alert, index }: { alert: CsvImportAlert; index: number }) {
  const cfg = SEVERITY_CONFIG[alert.severity as keyof typeof SEVERITY_CONFIG] ?? SEVERITY_CONFIG.low;
  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.05 * index }}
      className={cn("rounded-xl border p-4 flex gap-3 items-start", cfg.bg)}
    >
      <div className="mt-0.5"><SeverityIcon severity={alert.severity} /></div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className={cn("text-[10px] font-bold tracking-widest uppercase", cfg.color)}>{cfg.label}</span>
        </div>
        <p className="text-sm font-semibold text-foreground truncate">{alert.title}</p>
        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{alert.description}</p>
        <div className="mt-2 flex gap-3 text-xs text-muted-foreground">
          <span>From: <span className="text-foreground/80 font-mono">{alert.fromAccount.slice(0, 10)}</span></span>
          <span>To: <span className="text-foreground/80 font-mono">{alert.toAccount.slice(0, 10)}</span></span>
          <span>Score: <span className={cn("font-bold", cfg.color)}>{alert.riskScore.toFixed(0)}</span></span>
        </div>
      </div>
      <div className="text-right shrink-0">
        <span className="text-sm font-bold text-foreground">${Number(alert.amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
      </div>
    </motion.div>
  );
}

// ── Results panel ─────────────────────────────────────────────────────────────

function CsvResultsPanel({ result, onClose }: { result: ImportCsvResult; onClose: () => void }) {
  const critCount = result.alerts.filter(a => a.severity === "critical").length;
  const highCount = result.alerts.filter(a => a.severity === "high").length;
  const midCount  = result.alerts.filter(a => a.severity === "medium").length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }}
      className="mt-6 glass-card rounded-2xl border border-white/10 overflow-hidden"
    >
      {/* Header */}
      <div className="p-5 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center">
            <Upload className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h3 className="font-bold text-foreground">CSV Import Complete</h3>
            <p className="text-xs text-muted-foreground">
              {result.imported} transaction{result.imported !== 1 ? "s" : ""} processed ·
              {result.alerts.length} alert{result.alerts.length !== 1 ? "s" : ""} generated
            </p>
          </div>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-5 border-b border-white/5">
        {[
          { label: "Imported", value: result.imported, color: "text-primary" },
          { label: "Critical Alerts", value: critCount, color: "text-red-400" },
          { label: "High Alerts", value: highCount, color: "text-orange-400" },
          { label: "Medium Alerts", value: midCount, color: "text-yellow-400" },
        ].map(s => (
          <div key={s.label} className="bg-white/[0.03] rounded-xl border border-white/5 p-4 text-center">
            <div className={cn("text-2xl font-bold", s.color)}>{s.value}</div>
            <div className="text-xs text-muted-foreground mt-1">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-6 p-5">
        {/* Fund flow graph */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Network className="w-4 h-4 text-primary" />
            <h4 className="font-semibold text-foreground text-sm">Fund Flow Graph</h4>
            <span className="text-xs text-muted-foreground">({result.graphData.nodes.length} nodes · {result.graphData.edges.length} edges)</span>
          </div>
          {result.graphData.nodes.length > 0
            ? <CsvGraph graphData={result.graphData} />
            : <div className="h-[200px] flex items-center justify-center text-muted-foreground text-sm bg-[#0a0f1c] rounded-xl border border-white/10">No graph data</div>
          }
        </div>

        {/* Fraud alerts */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <ShieldAlert className="w-4 h-4 text-destructive" />
            <h4 className="font-semibold text-foreground text-sm">Fraud Alerts</h4>
            <span className="text-xs text-muted-foreground">({result.alerts.length} detected)</span>
          </div>
          {result.alerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-32 rounded-xl border border-white/10 bg-green-950/20 border-green-900">
              <CheckCircle2 className="w-8 h-8 text-green-400 mb-2" />
              <p className="text-sm text-green-400 font-medium">No fraud alerts — all transactions cleared</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1 custom-scroll">
              {result.alerts.map((alert, i) => (
                <AlertCard key={alert.id} alert={alert} index={i} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Imported transactions mini-table */}
      <div className="border-t border-white/5 p-5">
        <h4 className="font-semibold text-foreground text-sm mb-3">Imported Transactions</h4>
        <div className="overflow-x-auto rounded-xl border border-white/5">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-white/[0.03] text-muted-foreground font-semibold">
              <tr>
                <th className="px-4 py-3">From</th>
                <th className="px-4 py-3">To</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {result.transactions.map((tx, i) => (
                <motion.tr key={tx.id}
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.04 }}
                  className="hover:bg-white/[0.02] transition-colors"
                >
                  <td className="px-4 py-2.5 font-mono text-foreground/80">{tx.fromAccount.slice(0, 14)}</td>
                  <td className="px-4 py-2.5 font-mono text-foreground/80">{tx.toAccount.slice(0, 14)}</td>
                  <td className="px-4 py-2.5 font-semibold">
                    {new Intl.NumberFormat("en-US", { style: "currency", currency: tx.currency }).format(tx.amount)}
                  </td>
                  <td className="px-4 py-2.5"><RiskBadge level={tx.riskLevel} /></td>
                  <td className="px-4 py-2.5">
                    <span className={cn("font-bold",
                      tx.riskScore >= 80 ? "text-red-400" :
                      tx.riskScore >= 60 ? "text-orange-400" :
                      tx.riskScore >= 35 ? "text-yellow-400" : "text-green-400"
                    )}>{tx.riskScore.toFixed(0)}</span>
                  </td>
                  <td className="px-4 py-2.5"><TxStatusBadge status={tx.status} /></td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}

// ── Upload button ─────────────────────────────────────────────────────────────

function CsvUploadButton({ onResult, onError }: {
  onResult: (r: ImportCsvResult) => void;
  onError: (msg: string) => void;
}) {
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback((file: File) => {
    setLoading(true);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          if (results.data.length === 0) {
            onError("CSV is empty or has no valid rows.");
            setLoading(false);
            return;
          }

          // Normalize column names (case-insensitive, snake_case / camelCase)
          const norm = (row: Record<string, string>) => {
            const get = (...keys: string[]) => {
              for (const k of keys) {
                const match = Object.keys(row).find(rk => rk.toLowerCase().replace(/[_ -]/g, "") === k.toLowerCase().replace(/[_ -]/g, ""));
                if (match && row[match]) return row[match];
              }
              return "";
            };
            return {
              fromAccount:  get("fromaccount", "from", "fromacct", "sender", "source"),
              toAccount:    get("toaccount", "to", "toacct", "receiver", "destination", "recipient"),
              amount:       parseFloat(get("amount", "value", "sum", "total") || "0"),
              currency:     get("currency", "cur", "ccy") || "USD",
              description:  get("description", "desc", "memo", "note", "details"),
              country:      get("country", "countrycode", "nation"),
              channel:      get("channel", "method", "type", "paymentmethod"),
              timestamp:    get("timestamp", "date", "datetime", "time", "created"),
            };
          };

          const payload = results.data.map(norm).filter(r => r.fromAccount && r.toAccount && r.amount > 0);

          if (payload.length === 0) {
            onError("Could not parse transactions. Make sure CSV has from_account, to_account, and amount columns.");
            setLoading(false);
            return;
          }

          const result = await importCsvTransactions({ transactions: payload });
          onResult(result);
        } catch (err: any) {
          onError(err?.message ?? "Import failed. Please check your CSV format.");
        } finally {
          setLoading(false);
        }
      },
      error: (err) => {
        onError(`CSV parse error: ${err.message}`);
        setLoading(false);
      },
    });
  }, [onResult, onError]);

  const handleDrop = useCallback((e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }, [handleFile]);

  return (
    <>
      <input
        ref={fileInputRef} type="file" accept=".csv" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }}
      />
      <label
        onDrop={handleDrop} onDragOver={(e) => e.preventDefault()}
        onClick={() => fileInputRef.current?.click()}
        className={cn(
          "flex items-center gap-2 px-4 py-2 rounded-lg border font-medium text-sm cursor-pointer transition-all select-none",
          loading
            ? "bg-primary/10 border-primary/30 text-primary/60 pointer-events-none"
            : "bg-primary/10 border-primary/30 text-primary hover:bg-primary/20 hover:border-primary/50 active:scale-95"
        )}
      >
        <Upload className={cn("w-4 h-4", loading && "animate-bounce")} />
        {loading ? "Processing…" : "Upload CSV"}
      </label>
    </>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function TransactionsPage() {
  const [page, setPage]         = useState(1);
  const [status, setStatus]     = useState<TransactionStatus | "all">("all");
  const [riskLevel, setRiskLvl] = useState<TransactionRiskLevel | "all">("all");
  const [search, setSearch]     = useState("");
  const [csvResult, setCsvResult] = useState<ImportCsvResult | null>(null);
  const [csvError, setCsvError]   = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useGetTransactions({
    page, limit: 15,
    ...(status !== "all" && { status }),
    ...(riskLevel !== "all" && { riskLevel: riskLevel as TransactionRiskLevel }),
    ...(search && { search }),
  });

  const handleCsvResult = (result: ImportCsvResult) => {
    setCsvResult(result);
    setCsvError(null);
    // Refresh transaction list
    queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
  };

  return (
    <AppLayout>
      <div className="mb-6">
        <h1 className="text-3xl font-display font-bold text-foreground mb-2">Transactions Directory</h1>
        <p className="text-muted-foreground">Review and analyze all system transactions with real-time risk scoring.</p>
      </div>

      {/* Error banner */}
      <AnimatePresence>
        {csvError && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            className="mb-4 flex items-center gap-3 bg-red-950/50 border border-red-800 rounded-xl px-4 py-3 text-sm text-red-300">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{csvError}</span>
            <button onClick={() => setCsvError(null)} className="ml-auto hover:text-red-100 transition-colors"><X className="w-4 h-4" /></button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="glass-card rounded-2xl border border-white/5 overflow-hidden flex flex-col mb-6">
        {/* Filters + Upload */}
        <div className="p-4 border-b border-white/5 bg-white/[0.02] flex flex-col md:flex-row gap-4 justify-between items-center">
          <div className="flex-1 w-full relative group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
            <input
              type="text" placeholder="Search by ID, Account, or Amount..."
              value={search} onChange={(e) => setSearch(e.target.value)}
              className="w-full max-w-md bg-background/50 border border-border focus:border-primary/50 focus:ring-1 focus:ring-primary/50 rounded-lg py-2 pl-9 pr-4 text-sm text-foreground placeholder:text-muted-foreground transition-all outline-none"
            />
          </div>

          <div className="flex gap-3 w-full md:w-auto items-center">
            <div className="relative">
              <select value={status} onChange={(e) => setStatus(e.target.value as TransactionStatus | "all")}
                className="appearance-none bg-background/50 border border-border focus:border-primary/50 rounded-lg py-2 pl-4 pr-10 text-sm text-foreground outline-none cursor-pointer">
                <option value="all">All Statuses</option>
                {Object.values(TransactionStatus).map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <Filter className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            </div>

            <div className="relative">
              <select value={riskLevel} onChange={(e) => setRiskLvl(e.target.value as TransactionRiskLevel | "all")}
                className="appearance-none bg-background/50 border border-border focus:border-primary/50 rounded-lg py-2 pl-4 pr-10 text-sm text-foreground outline-none cursor-pointer">
                <option value="all">All Risks</option>
                {Object.values(TransactionRiskLevel).map(r => <option key={r} value={r}>{r}</option>)}
              </select>
              <Filter className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            </div>

            <CsvUploadButton onResult={handleCsvResult} onError={setCsvError} />
          </div>
        </div>

        {/* Upload hint */}
        <div className="px-4 py-2.5 border-b border-white/5 bg-primary/5 flex items-center gap-2 text-xs text-primary/80">
          <Upload className="w-3.5 h-3.5 shrink-0" />
          <span>CSV columns: <code className="font-mono">from_account, to_account, amount</code> (required) · <code className="font-mono">currency, description, country, channel, timestamp</code> (optional). Transactions &gt;$1,000 are flagged automatically.</span>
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
                    initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                    key={tx.id} className="hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="px-6 py-4 font-mono text-xs text-foreground/80">{tx.txHash.substring(0, 16)}…</td>
                    <td className="px-6 py-4 font-semibold text-foreground">
                      {new Intl.NumberFormat("en-US", { style: "currency", currency: tx.currency }).format(tx.amount)}
                    </td>
                    <td className="px-6 py-4"><TxStatusBadge status={tx.status} /></td>
                    <td className="px-6 py-4"><RiskBadge level={tx.riskLevel} /></td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-20 bg-background/50 rounded-full h-2 overflow-hidden border border-border">
                          <div
                            className={cn("h-full rounded-full",
                              tx.riskScore > 75 ? "bg-destructive" :
                              tx.riskScore > 50 ? "bg-orange-500" :
                              tx.riskScore > 25 ? "bg-yellow-500" : "bg-green-500"
                            )}
                            style={{ width: `${tx.riskScore}%` }}
                          />
                        </div>
                        <span className={cn("text-xs font-bold w-8",
                          tx.riskScore > 75 ? "text-red-400" :
                          tx.riskScore > 50 ? "text-orange-400" :
                          tx.riskScore > 25 ? "text-yellow-400" : "text-green-400"
                        )}>{tx.riskScore.toFixed(0)}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {format(new Date(tx.timestamp), "MMM d, yyyy HH:mm")}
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
              Showing <span className="font-semibold text-foreground">{(page - 1) * 15 + 1}</span>–<span className="font-semibold text-foreground">{Math.min(page * 15, data.total)}</span> of <span className="font-semibold text-foreground">{data.total}</span>
            </span>
            <div className="flex gap-2">
              <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
                className="px-4 py-2 rounded-lg bg-background border border-border text-foreground hover:bg-white/5 disabled:opacity-40 transition-colors text-sm font-medium">
                Previous
              </button>
              <button disabled={page * 15 >= data.total} onClick={() => setPage(p => p + 1)}
                className="px-4 py-2 rounded-lg bg-background border border-border text-foreground hover:bg-white/5 disabled:opacity-40 transition-colors text-sm font-medium">
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* CSV Results panel */}
      <AnimatePresence>
        {csvResult && (
          <CsvResultsPanel result={csvResult} onClose={() => setCsvResult(null)} />
        )}
      </AnimatePresence>
    </AppLayout>
  );
}
