import { readFileSync, writeFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, "../data/users.json");

export type UserRole = "admin" | "analyst";

export interface DbUser {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: UserRole;
  title: string;
  initials: string;
  createdAt: string;
  lastLogin: string | null;
}

export type PublicUser = Omit<DbUser, "passwordHash">;

function readDB(): DbUser[] {
  try {
    if (!existsSync(DB_PATH)) return [];
    return JSON.parse(readFileSync(DB_PATH, "utf-8"));
  } catch {
    return [];
  }
}

function writeDB(users: DbUser[]): void {
  writeFileSync(DB_PATH, JSON.stringify(users, null, 2), "utf-8");
}

function makeInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0]?.toUpperCase() ?? "")
    .slice(0, 2)
    .join("");
}

/** Seed the default admin on first run */
export async function seedDefaultAdmin(): Promise<void> {
  const users = readDB();
  if (users.find((u) => u.email === "tirumanimukesh@gmail.com")) return;

  const passwordHash = await bcrypt.hash("Friends@", 12);
  const admin: DbUser = {
    id: "usr-001",
    email: "tirumanimukesh@gmail.com",
    passwordHash,
    name: "Mukesh Tirumani",
    role: "admin",
    title: "Lead Investigator",
    initials: "MT",
    createdAt: new Date().toISOString(),
    lastLogin: null,
  };
  writeDB([...users, admin]);
}

export function getAllUsers(): PublicUser[] {
  return readDB().map(({ passwordHash: _pw, ...rest }) => rest);
}

export function findByEmail(email: string): DbUser | null {
  return readDB().find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
}

export function findById(id: string): DbUser | null {
  return readDB().find((u) => u.id === id) ?? null;
}

export function createUser(data: {
  email: string;
  password: string;
  name: string;
  role: UserRole;
  title?: string;
}): Promise<PublicUser> {
  return (async () => {
    const users = readDB();
    if (users.find((u) => u.email.toLowerCase() === data.email.toLowerCase())) {
      throw new Error("EMAIL_EXISTS");
    }
    const passwordHash = await bcrypt.hash(data.password, 12);
    const newUser: DbUser = {
      id: `usr-${Date.now()}`,
      email: data.email.toLowerCase().trim(),
      passwordHash,
      name: data.name.trim(),
      role: data.role,
      title: data.title ?? (data.role === "admin" ? "Administrator" : "Fraud Analyst"),
      initials: makeInitials(data.name),
      createdAt: new Date().toISOString(),
      lastLogin: null,
    };
    writeDB([...users, newUser]);
    const { passwordHash: _pw, ...pub } = newUser;
    return pub;
  })();
}

export async function verifyPassword(user: DbUser, plain: string): Promise<boolean> {
  return bcrypt.compare(plain, user.passwordHash);
}

export function touchLastLogin(id: string): void {
  const users = readDB();
  const idx = users.findIndex((u) => u.id === id);
  if (idx !== -1) {
    users[idx]!.lastLogin = new Date().toISOString();
    writeDB(users);
  }
}

export function deleteUser(id: string): boolean {
  const users = readDB();
  const filtered = users.filter((u) => u.id !== id);
  if (filtered.length === users.length) return false;
  writeDB(filtered);
  return true;
}
