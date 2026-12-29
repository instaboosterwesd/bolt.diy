import postgres, { type Sql } from 'postgres';

let schemaReady = false;

async function createSchema(sql: Sql) {
  await sql`CREATE TABLE IF NOT EXISTS app_users (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS app_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER REFERENCES app_users(id) ON DELETE CASCADE,
    admin_fingerprint TEXT,
    expires_at TIMESTAMPTZ NOT NULL
  )`;
  await sql`CREATE TABLE IF NOT EXISTS app_llm_keys (
    provider TEXT PRIMARY KEY,
    api_key TEXT,
    base_url TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`;
}

export function readEnv(env: unknown, name: string): string | undefined {
  return (env as Record<string, string | undefined> | undefined)?.[name] || process.env[name];
}

/** Workers cannot share sockets between requests, so every call opens and closes its own connection. */
export async function withDb<T>(env: unknown, run: (sql: Sql) => Promise<T>): Promise<T> {
  const url = readEnv(env, 'DATABASE_URL');

  if (!url) {
    throw new Error('DATABASE_URL is not set');
  }

  const sql = postgres(url, { max: 1, onnotice: () => undefined });

  try {
    if (!schemaReady) {
      await createSchema(sql);
      schemaReady = true;
    }

    return await run(sql);
  } finally {
    await sql.end({ timeout: 2 });
  }
}
