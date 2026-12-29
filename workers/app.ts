import { createRequestHandler, RouterContextProvider, type ServerBuild } from 'react-router';

import { gate } from '../app/lib/.server/auth/gate';

declare global {
  interface CloudflareEnvironment extends Env {}
}

const requestHandler = createRequestHandler(
  /*
   * The virtual module resolves to the generated server build; the cast bridges the
   * ambient declaration in `types/` to the `ServerBuild` shape the handler expects.
   */
  () => import('virtual:react-router/server-build') as unknown as Promise<ServerBuild>,
  import.meta.env.MODE,
);

export default {
  async fetch(request, env, ctx) {
    const context = new RouterContextProvider() as RouterContextProvider & {
      cloudflare: { env: Env; ctx: ExecutionContext };
    };

    context.cloudflare = { env, ctx };

    const gated = await gate(request, env);

    return gated instanceof Response ? gated : requestHandler(gated, context);
  },
} satisfies ExportedHandler<CloudflareEnvironment>;
