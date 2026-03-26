import { useState, FormEvent } from "react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { ShieldCheck, Eye, EyeOff, AlertCircle, Lock, Mail, LogIn } from "lucide-react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { findUser } from "@/lib/users";
import { useAuth } from "@/context/auth";

function cn(...inputs: string[]) {
  return twMerge(clsx(inputs));
}

export default function LoginPage() {
  const [, navigate]   = useLocation();
  const { login }      = useAuth();

  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw]     = useState(false);
  const [error, setError]       = useState("");
  const [loading, setLoading]   = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    // Simulate async auth delay
    await new Promise((r) => setTimeout(r, 700));

    const user = findUser(email, password);
    if (!user) {
      setError("Invalid email or password. Please try again.");
      setLoading(false);
      return;
    }

    login(user);
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden font-sans">
      {/* Background blobs */}
      <div className="absolute top-[-15%] left-[-10%] w-[55%] h-[55%] rounded-full bg-primary/8 blur-[130px] pointer-events-none" />
      <div className="absolute bottom-[-15%] right-[-10%] w-[50%] h-[50%] rounded-full bg-accent/6 blur-[120px] pointer-events-none" />
      <div className="absolute top-[40%] left-[60%] w-[30%] h-[30%] rounded-full bg-primary/5 blur-[100px] pointer-events-none" />

      {/* Subtle grid overlay */}
      <div
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage: `linear-gradient(rgba(255,255,255,0.3) 1px, transparent 1px),
                            linear-gradient(90deg, rgba(255,255,255,0.3) 1px, transparent 1px)`,
          backgroundSize: "40px 40px",
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 32, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-md"
      >
        {/* Card */}
        <div className="bg-card/80 backdrop-blur-2xl border border-white/10 rounded-3xl shadow-2xl shadow-black/40 overflow-hidden">
          {/* Top accent bar */}
          <div className="h-1 w-full bg-gradient-to-r from-primary via-primary/60 to-transparent" />

          <div className="p-8">
            {/* Logo + heading */}
            <div className="flex flex-col items-center mb-8">
              <motion.div
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.15, duration: 0.5, ease: "backOut" }}
                className="w-16 h-16 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center mb-5 shadow-lg shadow-primary/20"
              >
                <ShieldCheck className="w-9 h-9 text-primary" />
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                className="text-center"
              >
                <h1 className="text-3xl font-display font-bold text-foreground tracking-wide">
                  Aegis<span className="text-primary">.</span>
                </h1>
                <p className="text-muted-foreground text-sm mt-1">
                  Banking Fraud Detection Platform
                </p>
              </motion.div>
            </div>

            {/* Form */}
            <motion.form
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.35 }}
              onSubmit={handleSubmit}
              className="space-y-5"
            >
              {/* Email */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Email Address
                </label>
                <div className="relative group">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="your@email.com"
                    className={cn(
                      "w-full bg-background/60 border rounded-xl py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground/60 outline-none transition-all",
                      error
                        ? "border-destructive/60 focus:border-destructive focus:ring-1 focus:ring-destructive/30"
                        : "border-border focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
                    )}
                  />
                </div>
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Password
                </label>
                <div className="relative group">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                  <input
                    type={showPw ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={cn(
                      "w-full bg-background/60 border rounded-xl py-3 pl-10 pr-12 text-sm text-foreground placeholder:text-muted-foreground/60 outline-none transition-all",
                      error
                        ? "border-destructive/60 focus:border-destructive focus:ring-1 focus:ring-destructive/30"
                        : "border-border focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    tabIndex={-1}
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Error */}
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-2.5 bg-destructive/10 border border-destructive/30 rounded-xl px-4 py-3 text-sm text-destructive"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </motion.div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className={cn(
                  "w-full flex items-center justify-center gap-2.5 py-3.5 rounded-xl font-bold text-sm text-primary-foreground transition-all duration-200 shadow-lg",
                  loading
                    ? "bg-primary/60 cursor-not-allowed shadow-none"
                    : "bg-primary hover:bg-primary/90 shadow-primary/30 active:scale-[0.98]"
                )}
              >
                {loading ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                    </svg>
                    Authenticating…
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    Sign In to Aegis
                  </>
                )}
              </button>
            </motion.form>

            {/* Demo credentials hint */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
              className="mt-6 rounded-xl border border-white/8 bg-white/[0.03] p-4 text-xs space-y-2"
            >
              <p className="text-muted-foreground font-semibold uppercase tracking-wider text-[10px]">Demo Accounts</p>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Admin</span>
                  <span className="font-mono text-foreground/70">tirumanimukesh@gmail.com / Friends@</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Analyst</span>
                  <span className="font-mono text-foreground/70">analyst@aegis.com / Analyst@123</span>
                </div>
              </div>
            </motion.div>
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground/50 mt-5">
          © 2026 Aegis Fraud Detection Platform · Secured Connection
        </p>
      </motion.div>
    </div>
  );
}
