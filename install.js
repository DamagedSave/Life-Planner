// install.js — keeps the browser's install prompt (Android Chrome and similar)
// so Settings can show an "Install app" button. On iPhone there is no prompt;
// Settings shows the written Safari steps instead.

let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
});

// True when the browser has offered an install prompt we can show.
export function canInstall() {
  return deferredPrompt !== null;
}

// True when the app is already open as the installed home-screen app.
export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

// Shows the browser's install prompt. Returns true when the user accepted.
export async function promptInstall() {
  if (!deferredPrompt) return false;
  const prompt = deferredPrompt;
  deferredPrompt = null;
  prompt.prompt();
  const choice = await prompt.userChoice.catch(() => null);
  return choice?.outcome === 'accepted';
}
