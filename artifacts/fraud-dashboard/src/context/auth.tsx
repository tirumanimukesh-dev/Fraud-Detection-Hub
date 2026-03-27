import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";

const TOKEN_KEY = "aegis_jwt";

export type UserRole = "admin" | "analyst";

export interface Session {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  title: string;
  initials: string;
}

interface AuthContextValue {
  session: Session | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (data: SignupData) => Promise<void>;
  logout: () => void;
  authFetch: (input: RequestInfo, init?: RequestInit) => Promise<Response>;
}

export interface SignupData {
  email: string;
  password: string;
  name: string;
  role?: UserRole;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch(
  path: string,
  init?: RequestInit,
  token?: string | null,
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return fetch(`${BASE}${path}`, { ...init, headers });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken]     = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Verify token and hydrate session on mount
  useEffect(() => {
    if (!token) { setIsLoading(false); return; }
    apiFetch("/api/auth/me", { method: "GET" }, token)
      .then(async (res) => {
        if (!res.ok) throw new Error("invalid token");
        const user = await res.json();
        setSession({
          id: user.id, email: user.email, name: user.name,
          role: user.role, title: user.title, initials: user.initials,
        });
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setSession(null);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const body = await res.json();
      throw new Error(body.error ?? "Login failed");
    }
    const { token: jwt, user } = await res.json();
    localStorage.setItem(TOKEN_KEY, jwt);
    setToken(jwt);
    setSession({
      id: user.id, email: user.email, name: user.name,
      role: user.role, title: user.title, initials: user.initials,
    });
  };

  const signup = async (data: SignupData) => {
    const res = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const body = await res.json();
      throw new Error(body.error ?? "Signup failed");
    }
    const { token: jwt, user } = await res.json();
    localStorage.setItem(TOKEN_KEY, jwt);
    setToken(jwt);
    setSession({
      id: user.id, email: user.email, name: user.name,
      role: user.role, title: user.title, initials: user.initials,
    });
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setSession(null);
  };

  const authFetch = (input: RequestInfo, init?: RequestInit) =>
    apiFetch(input as string, init, token);

  return (
    <AuthContext.Provider value={{
      session, token, isAuthenticated: !!session, isLoading,
      login, signup, logout, authFetch,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
