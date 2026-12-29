import { withDb } from './db';

export interface LlmKey {
  provider: string;
  api_key: string | null;
  base_url: string | null;
}

export async function listLlmKeys(env: unknown): Promise<LlmKey[]> {
  return withDb(env, async (sql) => [
    ...(await sql<LlmKey[]>`SELECT provider, api_key, base_url FROM app_llm_keys ORDER BY provider`),
  ]);
}
