import { SESSION_STORAGE_KEYS, SESSION_CHANNEL_NAME, AUTH_COOKIE_NAME } from './constants';

export function getOrCreateBrowserId(): string {
  if (typeof window === 'undefined') return 'server-rendered-id';

  let browserId = localStorage.getItem(SESSION_STORAGE_KEYS.BROWSER_ID);
  if (!browserId) {
    // Generate persistent browser UUID
    browserId = 'brw_' + Math.random().toString(36).substring(2, 15) + '_' + Date.now().toString(36);
    localStorage.setItem(SESSION_STORAGE_KEYS.BROWSER_ID, browserId);
  }
  return browserId;
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(SESSION_STORAGE_KEYS.TOKEN);
}

export function setStoredToken(token: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SESSION_STORAGE_KEYS.TOKEN, token);
  document.cookie = `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}; path=/; max-age=604800; SameSite=Lax`;
  broadcastSessionEvent({ type: 'TOKEN_UPDATED', token });
}

export function removeStoredToken() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(SESSION_STORAGE_KEYS.TOKEN);
  localStorage.removeItem(SESSION_STORAGE_KEYS.USER);
  document.cookie = `${AUTH_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
  broadcastSessionEvent({ type: 'LOGOUT' });
}

// BroadcastChannel for cross-tab synchronization
let sessionChannel: BroadcastChannel | null = null;

export function getSessionChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined') return null;
  if (!sessionChannel && 'BroadcastChannel' in window) {
    sessionChannel = new BroadcastChannel(SESSION_CHANNEL_NAME);
  }
  return sessionChannel;
}

export function broadcastSessionEvent(message: { type: string; [key: string]: unknown }) {
  const channel = getSessionChannel();
  if (channel) {
    channel.postMessage(message);
  }
}
