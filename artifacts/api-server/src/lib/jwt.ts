import { SignJWT, jwtVerify } from "jose";

const SECRET_RAW = process.env["SESSION_SECRET"] ?? "aegis-super-secret-dev-key-32ch!!";
const secret = new TextEncoder().encode(SECRET_RAW);
const ISSUER = "aegis-fraud-platform";
const EXPIRY = "7d";

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  name: string;
  initials: string;
  title: string;
}

export async function signToken(payload: JwtPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setIssuer(ISSUER)
    .setExpirationTime(EXPIRY)
    .sign(secret);
}

export async function verifyToken(token: string): Promise<JwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret, { issuer: ISSUER });
    return payload as unknown as JwtPayload;
  } catch {
    return null;
  }
}
