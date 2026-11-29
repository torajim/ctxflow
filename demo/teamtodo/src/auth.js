import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// Session store: session id -> user id. Sessions travel in the `sid` cookie.
const sessions = new Map();

export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  const candidate = scryptSync(password, salt, 32);
  return timingSafeEqual(candidate, Buffer.from(hash, "hex"));
}

export function createUser(db, email, password) {
  const info = db.prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)").run(email, hashPassword(password));
  return Number(info.lastInsertRowid);
}

/** Returns a new session id, or null when the credentials are wrong. */
export function login(db, email, password) {
  const user = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(email);
  if (!user || !verifyPassword(password, user.password_hash)) return null;
  const sid = randomBytes(24).toString("hex");
  sessions.set(sid, user.id);
  return sid;
}

function parseCookies(header = "") {
  return Object.fromEntries(
    header.split(";").map((c) => c.trim().split("=")).filter(([k]) => k).map(([k, v]) => [k, decodeURIComponent(v ?? "")]),
  );
}

/** The logged-in user's id for this request, or null. */
export function userIdFromRequest(req) {
  const sid = parseCookies(req.headers.cookie).sid;
  return (sid && sessions.get(sid)) ?? null;
}
