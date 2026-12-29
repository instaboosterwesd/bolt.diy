import { redirect, type ActionFunctionArgs } from 'react-router';
import { ADMIN_COOKIE, USER_COOKIE, endSession } from '~/lib/.server/auth/auth';

export async function action({ request, context }: ActionFunctionArgs) {
  const env = context.cloudflare.env;
  const headers = new Headers();
  headers.append('Set-Cookie', await endSession(env, request, USER_COOKIE));
  headers.append('Set-Cookie', await endSession(env, request, ADMIN_COOKIE));

  return redirect('/login', { headers });
}

export const loader = () => redirect('/');
