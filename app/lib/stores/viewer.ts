import Cookies from 'js-cookie';
import { atom } from 'nanostores';
import { providersStore } from './settings';

export interface ClientViewer {
  name: string;
  isAdmin: boolean;
  providers: string[];
}

export const viewerStore = atom<ClientViewer | null>(null);

let applied = '';

/** Makes the providers the admin configured the only ones this browser offers. */
export function applyViewer(viewer: ClientViewer) {
  const key = JSON.stringify(viewer);

  if (key === applied) {
    return;
  }

  applied = key;

  for (const [name, config] of Object.entries(providersStore.get())) {
    providersStore.setKey(name, {
      ...config,
      settings: { ...config.settings, enabled: viewer.providers.includes(name) },
    });
  }

  if (viewer.providers.length && !viewer.providers.includes(Cookies.get('selectedProvider') ?? '')) {
    Cookies.set('selectedProvider', viewer.providers[0], { expires: 30 });
    Cookies.remove('selectedModel');
  }

  // Keys saved by an earlier version of the app are no longer used.
  Cookies.remove('apiKeys');
  Cookies.remove('providers');
  localStorage.setItem('bolt_onboarding_completed', 'true');
  viewerStore.set(viewer);
}
