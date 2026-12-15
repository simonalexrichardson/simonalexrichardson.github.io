// Sign-in by emailed link, and cookie sessions. Only hashes of tokens are stored,
// so a copy of the database can't be used to sign in as anyone.

import { randomToken, sha256 } from './util';

export type User = {
  id: number;
  client_id: number | null;
  name: string;
  email: string;
  is_admin: number;
  business: string | null;
};

const LINK_MINUTES = 20;
const LINKS_PER_HOUR = 5;
const SESSION_DAYS = 30;

const isHttps = (env: Env) => env.PORTAL_URL.startsWith('https://');
// __Host- cookies can only be set over https, by this exact host, for the whole site.
const cookieName = (env: Env) => (isHttps(env) ? '__Host-portal' : 'portal');

export async function findUserByEmail(env: Env, email: string): Promise<User | null> {
  return env.DB.prepare(
    `SELECT u.id, u.client_id, u.name, u.email, u.is_admin, c.business
       FROM users u LEFT JOIN clients c ON c.id = u.client_id
      WHERE u.email = ?1`,
  ).bind(email).first<User>();
}

/** You never need an invite: the admin account is made the first time you sign in. */
export async function ensureAdmin(env: Env, email: string): Promise<void> {
  if (!env.ADMIN_EMAIL || email.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase()) return;
  await env.DB.prepare(
    `INSERT INTO users (client_id, name, email, is_admin, created_at) VALUES (NULL, 'Simon', ?1, 1, ?2)
     ON CONFLICT(email) DO UPDATE SET is_admin = 1`,
  ).bind(email, Date.now()).run();
}

/** Returns a sign-in link, or null if this person has asked for too many this hour. */
export async function createLoginLink(env: Env, userId: number): Promise<string | null> {
  const now = Date.now();
  const recent = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM login_tokens WHERE user_id = ?1 AND created_at > ?2',
  ).bind(userId, now - 60 * 60 * 1000).first<{ n: number }>();
  if ((recent?.n ?? 0) >= LINKS_PER_HOUR) return null;

  const token = randomToken();
  await env.DB.prepare(
    'INSERT INTO login_tokens (token_hash, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)',
  ).bind(await sha256(token), userId, now + LINK_MINUTES * 60 * 1000, now).run();
  return `${env.PORTAL_URL}/auth?token=${encodeURIComponent(token)}`;
}

/** Uses up a sign-in token. Returns the user id if it was valid. */
export async function redeemToken(env: Env, token: string): Promise<number | null> {
  const now = Date.now();
  const row = await env.DB.prepare(
    `UPDATE login_tokens SET used_at = ?2
      WHERE token_hash = ?1 AND used_at IS NULL AND expires_at > ?2
      RETURNING user_id`,
  ).bind(await sha256(token), now).first<{ user_id: number }>();
  return row?.user_id ?? null;
}

export async function startSession(env: Env, userId: number): Promise<string> {
  const id = randomToken();
  const now = Date.now();
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO sessions (id_hash, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)')
      .bind(await sha256(id), userId, now + maxAge * 1000, now),
    // Tidy up: old sessions and used or expired sign-in links.
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?1').bind(now),
    env.DB.prepare('DELETE FROM login_tokens WHERE expires_at < ?1').bind(now - 24 * 60 * 60 * 1000),
  ]);
  return cookie(env, id, maxAge);
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie') ?? '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

export async function currentUser(request: Request, env: Env): Promise<User | null> {
  const id = readCookie(request, cookieName(env));
  if (!id) return null;
  const user = await env.DB.prepare(
    `SELECT u.id, u.client_id, u.name, u.email, u.is_admin, c.business
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN clients c ON c.id = u.client_id
      WHERE s.id_hash = ?1 AND s.expires_at > ?2`,
  ).bind(await sha256(id), Date.now()).first<User>();
  return user ?? null;
}

export async function endSession(request: Request, env: Env): Promise<string> {
  const id = readCookie(request, cookieName(env));
  if (id) await env.DB.prepare('DELETE FROM sessions WHERE id_hash = ?1').bind(await sha256(id)).run();
  return cookie(env, '', 0);
}

function cookie(env: Env, value: string, maxAge: number): string {
  return [
    `${cookieName(env)}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    isHttps(env) ? 'Secure' : '',
    `Max-Age=${maxAge}`,
  ].filter(Boolean).join('; ');
}
