import { readEnv, withDb } from './db';
import { parseCookies } from '~/lib/api/cookies';

export const USER_COOKIE = 'bolt_session';
export const ADMIN_COOKIE = 'bolt_admin';

const SESSION_DAYS = 30;
const ADMIN_SESSION_DAYS = 1;
const PBKDF2_ITERATIONS = 100_000;
const encoder = new TextEncoder();

export interface Viewer {
  user: { id: number; name: string; email: string } | null;
  isAdmin: boolean;
}

const toHex = (bytes: ArrayBuffer | Uint8Array) =>
  Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');

const fromHex = (hex: string) => new Uint8Array(hex.match(/../g)!.map((b) => parseInt(b, 16)));

const sha256 = async (value: string) => toHex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);

  return toHex(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS }, key, 256),
  );
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));

  return `${toHex(salt)}:${await derive(password, salt)}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':');

  return (await derive(password, fromHex(salt))) === hash;
}

function sessionCookie(request: Request, name: string, value: string, maxAge: number) {
  const secure =
    new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https'
      ? '; Secure'
      : '';

  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export async function createSession(env: unknown, request: Request, subject: { userId: number } | { admin: true }) {
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const isAdmin = 'admin' in subject;
  const days = isAdmin ? ADMIN_SESSION_DAYS : SESSION_DAYS;
  const userId = 'userId' in subject ? subject.userId : null;

  // Changing ADMIN_PASSWORD signs out every existing admin session.
  const fingerprint = isAdmin ? await sha256(readEnv(env, 'ADMIN_PASSWORD') ?? '') : null;
  const tokenHash = await sha256(token);

  await withDb(env, async (sql) => {
    await sql`DELETE FROM app_sessions WHERE expires_at < now()`;
    await sql`INSERT INTO app_sessions (token_hash, user_id, admin_fingerprint, expires_at)
      VALUES (${tokenHash}, ${userId}, ${fingerprint}, now() + make_interval(days => ${days}))`;
  });

  return sessionCookie(request, isAdmin ? ADMIN_COOKIE : USER_COOKIE, token, days * 86_400);
}

export async function endSession(env: unknown, request: Request, name: string) {
  const token = parseCookies(request.headers.get('Cookie'))[name];

  if (token) {
    const tokenHash = await sha256(token);
    await withDb(env, (sql) => sql`DELETE FROM app_sessions WHERE token_hash = ${tokenHash}`);
  }

  return sessionCookie(request, name, '', 0);
}

export async function getViewer(env: unknown, request: Request): Promise<Viewer> {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const userToken = cookies[USER_COOKIE];
  const adminToken = cookies[ADMIN_COOKIE];

  if (!userToken && !adminToken) {
    return { user: null, isAdmin: false };
  }

  const userHash = await sha256(userToken ?? '');
  const adminHash = await sha256(adminToken ?? '');
  const password = readEnv(env, 'ADMIN_PASSWORD');
  const fingerprint = password ? await sha256(password) : null;

  return withDb(env, async (sql) => {
    const [user] = await sql<NonNullable<Viewer['user']>[]>`
      SELECT u.id, u.name, u.email FROM app_sessions s JOIN app_users u ON u.id = s.user_id
      WHERE s.token_hash = ${userHash} AND s.expires_at > now()`;
    const admin = fingerprint
      ? await sql`SELECT 1 FROM app_sessions
          WHERE token_hash = ${adminHash} AND admin_fingerprint = ${fingerprint} AND expires_at > now()`
      : [];

    return { user: user ?? null, isAdmin: admin.length > 0 };
  });
}

const attempts = new Map<string, { count: number; resetAt: number }>();

/** Ten password attempts per client address every ten minutes. */
export function tooManyAttempts(request: Request) {
  const key = request.headers.get('x-real-ip') ?? 'local';
  const now = Date.now();
  const entry = attempts.get(key);

  if (!entry || entry.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + 600_000 });
    return false;
  }

  return ++entry.count > 10;
}

export async function signupAllowed(env: unknown) {
  return withDb(env, async (sql) => {
    const [row] = await sql`SELECT value FROM app_settings WHERE key = 'signup'`;
    return row?.value !== 'closed';
  });
}
