/** Service-worker registration and the browser's install prompt. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

let installPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

export function setupPwa(): void {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event as InstallPromptEvent;
    listeners.forEach((listener) => listener());
  });
}

export const canInstall = (): boolean => installPrompt !== null;

export function promptInstall(): void {
  if (!installPrompt) return;
  void installPrompt.prompt();
  installPrompt = null;
  listeners.forEach((listener) => listener());
}

/** Lets React re-render when the install prompt becomes available or is used. */
export function subscribeInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
