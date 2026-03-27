import { Router, type IRouter } from "express";
import {
  findByEmail,
  findById,
  createUser,
  verifyPassword,
  touchLastLogin,
  getAllUsers,
  deleteUser,
  type UserRole,
} from "../lib/users-db.js";
import { signToken } from "../lib/jwt.js";
import { requireAuth, requireAdmin } from "../middleware/auth-middleware.js";

const router: IRouter = Router();

// ── POST /api/auth/signup ─────────────────────────────────────────────────────

router.post("/signup", async (req, res) => {
  try {
    const { email, password, name, role = "analyst", title } = req.body as {
      email: string; password: string; name: string;
      role?: UserRole; title?: string;
    };

    if (!email || !password || !name) {
      return res.status(400).json({ error: "email, password and name are required" });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }
    if (!/\S+@\S+\.\S+/.test(email)) {
      return res.status(400).json({ error: "Invalid email address" });
    }

    const safeRole: UserRole = role === "admin" ? "admin" : "analyst";
    const user = await createUser({ email, password, name, role: safeRole, title });
    const token = await signToken({
      sub: user.id, email: user.email, role: user.role,
      name: user.name, initials: user.initials, title: user.title,
    });

    res.status(201).json({ token, user });
  } catch (err: any) {
    if (err?.message === "EMAIL_EXISTS") {
      return res.status(409).json({ error: "An account with this email already exists" });
    }
    req.log.error({ err }, "Signup error");
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── POST /api/auth/login ──────────────────────────────────────────────────────

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body as { email: string; password: string };

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const user = findByEmail(email);
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const valid = await verifyPassword(user, password);
    if (!valid) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    touchLastLogin(user.id);

    const token = await signToken({
      sub: user.id, email: user.email, role: user.role,
      name: user.name, initials: user.initials, title: user.title,
    });

    const { passwordHash: _pw, ...pub } = user;
    res.json({ token, user: pub });
  } catch (err) {
    req.log.error({ err }, "Login error");
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── GET /api/auth/me ──────────────────────────────────────────────────────────

router.get("/me", requireAuth, (req, res) => {
  const user = findById(req.user!.sub);
  if (!user) return res.status(404).json({ error: "User not found" });
  const { passwordHash: _pw, ...pub } = user;
  res.json(pub);
});

// ── GET /api/auth/users — admin only ─────────────────────────────────────────

router.get("/users", requireAdmin, (_req, res) => {
  res.json(getAllUsers());
});

// ── DELETE /api/auth/users/:id — admin only ───────────────────────────────────

router.delete("/users/:id", requireAdmin, (req, res) => {
  if (req.params.id === req.user!.sub) {
    return res.status(400).json({ error: "You cannot delete your own account" });
  }
  const removed = deleteUser(req.params.id);
  if (!removed) return res.status(404).json({ error: "User not found" });
  res.json({ success: true });
});

export default router;
