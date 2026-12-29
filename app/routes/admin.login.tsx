import { redirect, useActionData, type ActionFunctionArgs, type MetaFunction } from 'react-router';
import { AuthForm, AuthShell, Field } from '~/components/auth/AuthShell';
import { createSession, tooManyAttempts } from '~/lib/.server/auth/auth';
import { readEnv } from '~/lib/.server/auth/db';

export const meta: MetaFunction = () => [{ title: 'Admin · Bolt' }];

export async function action({ request, context }: ActionFunctionArgs) {
  if (tooManyAttempts(request)) {
    return { error: 'Too many attempts. Try again in a few minutes.' };
  }

  const env = context.cloudflare.env;
  const expected = readEnv(env, 'ADMIN_PASSWORD');

  if (!expected) {
    return { error: 'ADMIN_PASSWORD is not set on the server.' };
  }

  if ((await request.formData()).get('password') !== expected) {
    return { error: 'Wrong password.' };
  }

  return redirect('/admin', { headers: { 'Set-Cookie': await createSession(env, request, { admin: true }) } });
}

export default function AdminLogin() {
  const data = useActionData<typeof action>();

  return (
    <AuthShell title="Admin" subtitle="Manage model keys and users.">
      <AuthForm submit="Open dashboard" error={data?.error}>
        <Field label="Admin password" name="password" type="password" autoComplete="current-password" />
      </AuthForm>
    </AuthShell>
  );
}
