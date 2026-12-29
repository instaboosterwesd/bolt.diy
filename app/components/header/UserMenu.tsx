import { useStore } from '@nanostores/react';
import { Form } from 'react-router';
import { viewerStore } from '~/lib/stores/viewer';

export function UserMenu() {
  const viewer = useStore(viewerStore);

  if (!viewer) {
    return null;
  }

  const link =
    'rounded-lg border border-bolt-elements-borderColor bg-transparent px-3 py-1.5 text-sm text-bolt-elements-textPrimary hover:bg-bolt-elements-item-backgroundActive';

  return (
    <div className="ml-auto flex items-center gap-2 pl-3">
      {viewer.isAdmin && (
        <a href="/admin" className={link}>
          Admin
        </a>
      )}
      <span
        title={viewer.name}
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-fuchsia-500 text-sm font-semibold text-white"
      >
        {viewer.name.charAt(0).toUpperCase()}
      </span>
      <Form method="post" action="/logout" reloadDocument>
        <button className={link}>Sign out</button>
      </Form>
    </div>
  );
}
