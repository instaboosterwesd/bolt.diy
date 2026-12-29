import { useStore } from '@nanostores/react';
import { chatStore } from '~/lib/stores/chat';

/** The soft colour wash behind the home prompt. It fades out once a chat starts. */
export function HomeGlow() {
  const { started } = useStore(chatStore);

  if (started) {
    return null;
  }

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute left-1/2 top-[55%] h-[55vh] w-[100vw] -translate-x-1/2 rounded-full blur-[130px] opacity-35 bg-gradient-to-r from-blue-600 via-fuchsia-600 to-orange-500" />
    </div>
  );
}
