import { API_BASE_URL } from './constants';

/**
 * Normalizes uploaded image URLs so legacy `/uploads/...`, `http://` mixed-content links,
 * or localhost URLs resolve cleanly through the active backend `${API_BASE_URL}/uploads/...` route.
 */
export function resolveMediaUrl(rawUrl?: string | null): string {
  const trimmed = rawUrl?.trim() || '';
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed;

  const cleanApiBase = API_BASE_URL.replace(/\/+$/, '');

  // Relative `/uploads/...` -> route through `/api/v1/uploads/...`
  if (trimmed.startsWith('/uploads/')) {
    return `${cleanApiBase}${trimmed}`;
  }
  if (trimmed.startsWith('/api/')) {
    const origin = cleanApiBase.replace(/\/api\/v1$/, '');
    return `${origin}${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    const pathname = parsed.pathname;

    // If URL points to CareSago `/uploads/...` or `/api/v1/uploads/...`, normalize to active API_BASE_URL
    if (pathname.startsWith('/uploads/')) {
      return `${cleanApiBase}${pathname}`;
    }
    if (pathname.includes('/api/v1/uploads/')) {
      const idx = pathname.indexOf('/uploads/');
      return `${cleanApiBase}${pathname.slice(idx)}`;
    }

    // Upgrade mixed-content HTTP for the active HTTPS site
    if (
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      parsed.protocol === 'http:' &&
      parsed.hostname === window.location.hostname
    ) {
      parsed.protocol = 'https:';
      return parsed.toString();
    }
  } catch {
    // Non-URL strings fall through unchanged
  }

  return trimmed;
}
