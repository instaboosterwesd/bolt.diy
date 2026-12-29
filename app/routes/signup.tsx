import {
  redirect,
  useActionData,
  useLoaderData,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  type MetaFunction,
} from 'react-router';
import { AuthForm, AuthShell, Field } from '~/components/auth/AuthShell';
import { createSession, hashPassword, signupAllowed, tooManyAttempts } from '~/lib/.server/auth/auth';
import { withDb } from '~/lib/.server/auth/db';

export const meta: MetaFunction = () => [{ title: 'Sign up · Bolt' }];

export async function loader({ context }: LoaderFunctionArgs) {
  return { open: await signupAllowed(context.cloudflare.env) };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const env = context.cloudflare.env;

  if (tooManyAttempts(request)) {
    return { error: 'Too many attempts. Try again in a few minutes.' };
  }

  if (!(await signupAllowed(env))) {
    return { error: 'Sign up is closed.' };
  }

  const form = await request.formData();
  const name = String(form.get('name') ?? '').trim();

  const email = String(form.get('email') ?? '')
    .trim()
    .toLowerCase();

  const password = String(form.get('password') ?? '');

  if (!name || name.length > 80 || email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'Enter your name and a valid email.' };
  }

  if (password.length < 8 || password.length > 200) {
    return { error: 'Password must be at least 8 characters.' };
  }

  const passwordHash = await hashPassword(password);

  const [user] = await withDb(
    env,
    (sql) => sql<{ id: number }[]>`
      INSERT INTO app_users (name, email, password_hash) VALUES (${name}, ${email}, ${passwordHash})
      ON CONFLICT (email) DO NOTHING RETURNING id`,
  );

  if (!user) {
    return { error: 'That email already has an account.' };
  }

  return redirect('/', { headers: { 'Set-Cookie': await createSession(env, request, { userId: user.id }) } });
}

export default function Signup() {
  const { open } = useLoaderData<typeof loader>();
  const data = useActionData<typeof action>();

  return (
    <AuthShell title="Create your account" subtitle="Describe an app and watch it get built.">
      {open ? (
        <AuthForm submit="Sign up" error={data?.error}>
          <Field label="Name" name="name" autoComplete="name" />
          <Field label="Email" name="email" type="email" autoComplete="email" />
          <Field label="Password" name="password" type="password" minLength={8} autoComplete="new-password" />
        </AuthForm>
      ) : (
        <p className="text-sm text-white/70">Sign up is closed right now.</p>
      )}
      <p className="mt-5 text-center text-sm text-white/60">
        Have an account?{' '}
        <a href="/login" className="text-white underline">
          Sign in
        </a>
      </p>
    </AuthShell>
  );
}
