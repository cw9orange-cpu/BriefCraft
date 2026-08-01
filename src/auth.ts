import { getCookie, setCookie, deleteCookie } from "@tanstack/start-server-core";
import { sql, ensureSchema } from "./db";
const COOKIE = "briefcraft_session";
export type User = { id: string; email: string; credits_remaining: number };
export async function currentUser(): Promise<User | null> {
  await ensureSchema(); const token = getCookie(COOKIE); if (!token) return null;
  const result = await sql()`select u.id, u.email, u.credits_remaining from users u join sessions s on s.user_id=u.id where s.token=${token} and s.expires_at > now()`;
  return (result[0] as User | undefined) ?? null;
}
export async function createSession(userId: string) { const token = Bun.Crypto.randomUUID(); await sql()`insert into sessions (user_id, token, expires_at) values (${userId}, ${token}, now() + interval '7 days')`; setCookie(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 604800, path: "/" }); }
export function clearSession() { deleteCookie(COOKIE, { path: "/" }); }
export async function hashPassword(password: string) { return Bun.password.hash(password); }
export async function verifyPassword(password: string, hash: string) { return Bun.password.verify(password, hash); }
export async function requireUser() { const user = await currentUser(); if (!user) throw new Error("Please log in to continue."); return user; }
