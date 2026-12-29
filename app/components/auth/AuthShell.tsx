import type { ReactNode } from 'react';
import { Form } from 'react-router';

export function Glow() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute left-1/2 top-[35%] h-[70vh] w-[110vw] -translate-x-1/2 rounded-full blur-[120px] opacity-60 bg-gradient-to-r from-blue-600 via-fuchsia-600 to-orange-500" />
    </div>
  );
}

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="min-h-full w-full flex items-center justify-center bg-[#0b0b0f] p-4">
      <Glow />
      <div className="relative w-full max-w-sm rounded-2xl border border-white/10 bg-[#121218]/90 p-8 shadow-2xl backdrop-blur">
        <img src="/logo-dark-styled.png" alt="Bolt" className="w-24 mb-6" />
        <h1 className="text-2xl font-semibold text-white">{title}</h1>
        <p className="mt-1 mb-6 text-sm text-white/60">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

export function Field(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const { label, ...input } = props;

  return (
    <label className="block text-sm text-white/70">
      {label}
      <input
        required
        {...input}
        className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white outline-none focus:border-fuchsia-500"
      />
    </label>
  );
}

export function AuthForm({ submit, error, children }: { submit: string; error?: string; children: ReactNode }) {
  return (
    <Form method="post" reloadDocument className="flex flex-col gap-4">
      {children}
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      <button type="submit" className="rounded-lg bg-white py-2 font-medium text-black hover:bg-white/90">
        {submit}
      </button>
    </Form>
  );
}
