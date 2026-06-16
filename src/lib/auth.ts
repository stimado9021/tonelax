import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "tonelax_session";
const SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 12;

function secret() {
  return process.env.AUTH_SECRET || "tonelax-dev-secret";
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("hex");
}

export function makeSessionToken(username: string) {
  const payload = `${username}:${Date.now()}`;
  return `${payload}.${sign(payload)}`;
}

export function validSessionToken(token?: string) {
  if (!token || !token.includes(".")) return false;
  const [payload, signature] = token.split(".");
  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  const issuedAt = Number(payload.split(":").at(-1));
  return Number.isFinite(issuedAt) && Date.now() - issuedAt <= SESSION_MAX_AGE_MS;
}

export async function isLoggedIn() {
  const cookieStore = await cookies();
  return validSessionToken(cookieStore.get(COOKIE_NAME)?.value);
}

export async function setSession(username: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, makeSessionToken(username), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE_MS / 1000,
    path: "/",
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export function validSupervisor(username: string, password: string) {
  return (
    username === (process.env.SUPERVISOR_USER || "supervisor") &&
    password === (process.env.SUPERVISOR_PASSWORD || "tonelax2026")
  );
}
