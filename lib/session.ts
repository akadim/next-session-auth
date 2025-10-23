import crypto from "crypto";
import pool, { query } from "./db";
import { cookies } from "next/headers";
import { useCallback } from "react";

const SESSION_DURATION_HOURS = parseInt(
  process.env.SESSION_DURATION_HOURS || "24"
);
const SESSION_COOKIE_NAME = "session_id";

export interface User {
  id: number;
  email: string;
  name: string;
  created_at: Date;
  updated_at: Date;
}

export interface Session {
  id: string;
  user_id: number;
  expires_at: Date;
  created_at: Date;
}

function generateSessionId() {
  return crypto.randomBytes(32).toString("hex");
}

export async function createSession(userId: number): Promise<string> {
  // Get the Session Id
  const sessionId = generateSessionId();
  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + SESSION_DURATION_HOURS);
  // Store the Session Id and User Id in the session table
  await query(
    "INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES ($1, $2, $3, $4)",
    [sessionId, userId, expiresAt]
  );
  // Store the Session Id in a cookie
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: expiresAt,
    path: "/",
  });

  return sessionId;
}

export async function getSession(): Promise<Session | null> {
  // Gett session Id from the cookie
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  // Get the session from the session table in the database
  if (!sessionId) {
    return null;
  }
  const result = await query(
    "SELECT * FROM sessions WHERE id = $1 and expires_at > NOW()",
    [sessionId]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return result.rows[0] as Session;
}

export async function getCurrentUser(): Promise<User | null> {
  // get the session from the session table in the database
  const session = await getSession();
  // get the User from the user table in the database
  if (session === null) {
    return null;
  }
  const result = await query(
    "SELECT id, email, name, created_at, updated_at FROM users WHERE id = $1",
    [session.user_id]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return result.rows[0] as User;
}

export async function deleteSession(): Promise<void> {
  // get the Session Id from the cookie
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  // delete the session from the session table in the database
  await query("DELETE FROM sessions WHERE id = $1", [sessionId]);
  // delete the session from the cookie
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function deleteAllUserSessions(userId: number): Promise<void> {
  await query("DELETE FROM sessions WHERE user_id = $1", [userId]);
}

export async function cleanupExpiredSessions(): Promise<void> {
  await query("DELETE FROM session WHERE expires_at < NOW()");
}

export async function requireAuth(): Promise<User> {
  const user = await getCurrentUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  return user;
}
