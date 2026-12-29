import { redirect, useActionData, type ActionFunctionArgs, type MetaFunction } from 'react-router';
import { AuthForm, AuthShell, Field } from '~/components/auth/AuthShell';
import { createSession, tooManyAttempts, verifyPassword } from '~/lib/.server/auth/auth';
import { withDb } from '~/lib/.server/auth/db';

export const meta: MetaFunction = () => [{ title: 'Sign in · Bolt' }];

export async function action({ request, context }: ActionFunctionArgs) {
  if (tooManyAttempts(request)) {
    return { error: 'Too many attempts. Try again in a few minutes.' };
  }

  const env = context.cloudflare.env;
  const form = await request.formData();

  const email = String(form.get('email') ?? '')
    .trim()
    .toLowerCase();

  const [user] = await withDb(
    env,
    (sql) => sql<{ id: number; password_hash: string }[]>`
      SELECT id, password_hash FROM app_users WHERE email = ${email}`,
  );

  if (!user || !(await verifyPassword(String(form.get('password') ?? ''), user.password_hash))) {
    return { error: 'Wrong email or password.' };
  }

  return redirect('/', { headers: { 'Set-Cookie': await createSession(env, request, { userId: user.id }) } });
}

export default function Login() {
  const data = useActionData<typeof action>();

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to keep building.">
      <AuthForm submit="Sign in" error={data?.error}>
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
      </AuthForm>
      <p className="mt-5 text-center text-sm text-white/60">
        New here?{' '}
        <a href="/signup" className="text-white underline">
          Create an account
        </a>
      </p>
    </AuthShell>
  );
}
