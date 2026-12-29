import { getViewer } from './auth';
import { listLlmKeys } from './llm-keys';

const PUBLIC_PATHS = new Set(['/login', '/signup', '/logout', '/admin/login', '/api/health']);

/** Only these routes receive the admin's keys. Everything else, the git proxy included, never sees them. */
const KEY_ROUTES = /^\/api\/(chat|llmcall|enhancer|check-env-key|models(\/[^/]+)?)$/;

/** Settings that change the server for every user. */
const ADMIN_API = /^\/api\/(mcp-update-config|update|system(\/.*)?)$/;

/** The path as React Router will match it: decoded, lower case, without the data suffix. */
function routePath(url: string) {
  let path = new URL(url).pathname;

  try {
    path = decodeURIComponent(path);
  } catch {
    // An undecodable path matches no public route and stays protected.
  }

  path = path
    .toLowerCase()
    .replace(/\.data$/, '')
    .replace(/\/+$/, '');

  return path === '' || path === '/_root' ? '/' : path;
}

/**
 * Runs before every request reaches a route. Returns a response to stop the
 * request, or the request to continue with.
 */
export async function gate(request: Request, env: unknown): Promise<Request | Response> {
  const path = routePath(request.url);
  const headers = new Headers(request.headers);

  // Provider keys and base URLs come from the admin only, never from the browser.
  const cookies = (headers.get('Cookie') ?? '')
    .split(';')
    .map((cookie) => cookie.trim())
    .filter((cookie) => {
      let name = cookie.split('=')[0].trim();

      try {
        name = decodeURIComponent(name);
      } catch {
        return false;
      }

      return name !== '' && name !== 'apiKeys' && name !== 'providers';
    });

  if (!PUBLIC_PATHS.has(path)) {
    const viewer = await getViewer(env, request);
    const isApi = path.startsWith('/api/');
    const needsAdmin = path === '/admin' || path.startsWith('/admin/') || ADMIN_API.test(path);

    if (needsAdmin && !viewer.isAdmin) {
      return isApi
        ? Response.json({ error: true, message: 'Admin only' }, { status: 403 })
        : redirectTo('/admin/login');
    }

    if (!viewer.user && !viewer.isAdmin) {
      return isApi ? Response.json({ error: true, message: 'Please sign in' }, { status: 401 }) : redirectTo('/login');
    }

    if (KEY_ROUTES.test(path)) {
      const keys = await listLlmKeys(env);
      const apiKeys: Record<string, string> = {};
      const providers: Record<string, { enabled: boolean; baseUrl?: string }> = {};

      for (const key of keys) {
        if (key.api_key) {
          apiKeys[key.provider] = key.api_key;
        }

        providers[key.provider] = { enabled: true, baseUrl: key.base_url ?? undefined };
      }

      cookies.push(`apiKeys=${encodeURIComponent(JSON.stringify(apiKeys))}`);
      cookies.push(`providers=${encodeURIComponent(JSON.stringify(providers))}`);
    }
  }

  headers.set('Cookie', cookies.join('; '));

  return new Request(request, { headers });
}

function redirectTo(location: string) {
  return new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store' } });
}
