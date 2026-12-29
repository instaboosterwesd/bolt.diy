import {
  Form,
  redirect,
  useLoaderData,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  type MetaFunction,
} from 'react-router';
import { getViewer, signupAllowed } from '~/lib/.server/auth/auth';
import { withDb } from '~/lib/.server/auth/db';
import { listLlmKeys } from '~/lib/.server/auth/llm-keys';
import { LLMManager } from '~/lib/modules/llm/manager';

export const meta: MetaFunction = () => [{ title: 'Admin dashboard · Bolt' }];

async function requireAdmin(env: unknown, request: Request) {
  if (!(await getViewer(env, request)).isAdmin) {
    throw redirect('/admin/login');
  }
}

export async function loader({ request, context }: LoaderFunctionArgs) {
  const env = context.cloudflare.env;
  await requireAdmin(env, request);

  const keys = await listLlmKeys(env);

  const providers = LLMManager.getInstance()
    .getAllProviders()
    .map(({ name, config }) => ({ name, needsUrl: Boolean(config.baseUrlKey) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const users = await withDb(env, async (sql) => [
    ...(await sql<{ id: number; name: string; email: string; joined: string }[]>`
      SELECT id, name, email, to_char(created_at, 'DD Mon YYYY') AS joined FROM app_users ORDER BY id DESC`),
  ]);

  return {
    providers,
    users,
    signupOpen: await signupAllowed(env),

    // Only the last four characters of a saved key ever leave the server.
    keys: keys.map((key) => ({
      provider: key.provider,
      hint: key.api_key ? `••••${key.api_key.slice(-4)}` : '',
      baseUrl: key.base_url ?? '',
    })),
  };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const env = context.cloudflare.env;
  await requireAdmin(env, request);

  const form = await request.formData();
  const field = (name: string) => String(form.get(name) ?? '').trim();
  const intent = field('intent');
  const provider = field('provider');

  await withDb(env, async (sql) => {
    if (intent === 'save-key' && LLMManager.getInstance().getProvider(provider)) {
      const apiKey = field('apiKey') || null;
      const baseUrl = field('baseUrl') || null;

      if (apiKey || baseUrl) {
        await sql`INSERT INTO app_llm_keys (provider, api_key, base_url) VALUES (${provider}, ${apiKey}, ${baseUrl})
          ON CONFLICT (provider) DO UPDATE SET api_key = ${apiKey}, base_url = ${baseUrl}, updated_at = now()`;
      }
    } else if (intent === 'remove-key') {
      await sql`DELETE FROM app_llm_keys WHERE provider = ${provider}`;
    } else if (intent === 'delete-user') {
      await sql`DELETE FROM app_users WHERE id = ${Number(field('id')) || 0}`;
    } else if (intent === 'signup') {
      const value = field('value') === 'open' ? 'open' : 'closed';
      await sql`INSERT INTO app_settings (key, value) VALUES ('signup', ${value})
        ON CONFLICT (key) DO UPDATE SET value = ${value}`;
    }
  });

  return null;
}

const input =
  'w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-fuchsia-500';

const card = 'rounded-2xl border border-white/10 bg-[#121218] p-5';
const quiet = 'rounded-lg border border-white/15 bg-transparent px-3 py-1.5 text-sm text-white/80 hover:bg-white/10';

export default function Admin() {
  const { providers, keys, users, signupOpen } = useLoaderData<typeof loader>();

  return (
    <div className="h-full w-full overflow-y-auto bg-[#0b0b0f] text-white">
      <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 sm:p-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">Admin dashboard</h1>
          <div className="flex gap-2">
            <a href="/" className={quiet}>
              Open builder
            </a>
            <Form method="post" action="/logout" reloadDocument>
              <button className={quiet}>Sign out</button>
            </Form>
          </div>
        </header>

        <div className="grid grid-cols-3 gap-3">
          {[
            ['Users', users.length],
            ['Model providers', keys.length],
            ['Sign up', signupOpen ? 'Open' : 'Closed'],
          ].map(([label, value]) => (
            <div key={label} className={card}>
              <div className="text-sm text-white/50">{label}</div>
              <div className="mt-1 text-2xl font-semibold">{value}</div>
            </div>
          ))}
        </div>

        <section className={card}>
          <h2 className="text-lg font-medium">LLM API keys</h2>
          <p className="mb-4 text-sm text-white/50">Everyone who signs in builds with these keys.</p>
          <Form method="post" className="grid gap-3 sm:grid-cols-[180px_1fr_auto]">
            <input type="hidden" name="intent" value="save-key" />
            <select
              name="provider"
              aria-label="Provider"
              className={`${input} [&>option]:text-black`}
              defaultValue="Anthropic"
            >
              {providers.map((p) => (
                <option key={p.name}>{p.name}</option>
              ))}
            </select>
            <input
              name="apiKey"
              type="password"
              autoComplete="off"
              placeholder="API key"
              aria-label="API key"
              className={input}
            />
            <button className="rounded-lg bg-white px-5 py-2 text-sm font-medium text-black hover:bg-white/90">
              Save
            </button>
            <input
              name="baseUrl"
              type="url"
              placeholder="Base URL (only for Ollama, LM Studio or OpenAI-compatible)"
              aria-label="Base URL"
              className={`${input} sm:col-span-3`}
            />
          </Form>
          <ul className="mt-4 divide-y divide-white/10">
            {keys.map((key) => (
              <li key={key.provider} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className="font-medium">{key.provider}</span>
                <span className="flex-1 truncate text-white/50">
                  {[key.hint, key.baseUrl].filter(Boolean).join(' · ')}
                </span>
                <Form method="post">
                  <input type="hidden" name="intent" value="remove-key" />
                  <input type="hidden" name="provider" value={key.provider} />
                  <button className={quiet}>Remove</button>
                </Form>
              </li>
            ))}
            {keys.length === 0 && (
              <li className="py-3 text-sm text-white/50">No keys yet. Add one so users can build.</li>
            )}
          </ul>
        </section>

        <section className={card}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-medium">Users</h2>
            <Form method="post">
              <input type="hidden" name="intent" value="signup" />
              <input type="hidden" name="value" value={signupOpen ? 'closed' : 'open'} />
              <button className={quiet}>{signupOpen ? 'Close sign up' : 'Open sign up'}</button>
            </Form>
          </div>
          <ul className="mt-2 divide-y divide-white/10">
            {users.map((user) => (
              <li key={user.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{user.name}</div>
                  <div className="truncate text-white/50">
                    {user.email} · joined {user.joined}
                  </div>
                </div>
                <Form method="post" onSubmit={(e) => !confirm(`Delete ${user.email}?`) && e.preventDefault()}>
                  <input type="hidden" name="intent" value="delete-user" />
                  <input type="hidden" name="id" value={user.id} />
                  <button className={quiet}>Delete</button>
                </Form>
              </li>
            ))}
            {users.length === 0 && <li className="py-3 text-sm text-white/50">No users yet.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
