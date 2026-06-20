import { createHmac } from "node:crypto";
import type { Context, Next } from "hono";
import { env } from "../env.js";

export interface JwtUser {
  userId: string;
  email: string;
  role?: string;
}

function signPart(data: string): string {
  return createHmac("sha256", env.jwtSecret).update(data).digest("base64url");
}

export function verifyJwt(token: string): JwtUser {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Token inválido");

  const expected = signPart(`${parts[0]}.${parts[1]}`);
  if (parts[2] !== expected) throw new Error("Token inválido");

  const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString()) as JwtUser;
  if (!payload.userId) throw new Error("Token inválido");
  return payload;
}

export async function authMiddleware(c: Context, next: Next) {
  const header = c.req.header("Authorization");
  if (!header?.startsWith("Bearer ")) {
    return c.json({ message: "Unauthorized" }, 401);
  }
  try {
    const user = verifyJwt(header.slice(7));
    c.set("user", user);
    await next();
  } catch {
    return c.json({ message: "Token inválido" }, 401);
  }
}

export function getUser(c: Context): JwtUser {
  return c.get("user") as JwtUser;
}
