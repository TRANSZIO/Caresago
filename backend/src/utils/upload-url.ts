import { Request } from 'express';
import { env } from '../config/env';

/**
 * Builds an externally reachable HTTPS/HTTP URL for uploaded files served under ${API_PREFIX}/uploads.
 */
export function buildUploadPublicUrl(
  req: Request,
  folder: 'machines' | 'products',
  filename: string
): { url: string; relativePath: string } {
  const apiPrefix = (env.API_PREFIX || '/api/v1').replace(/\/+$/, '');
  const relativePath = `${apiPrefix}/uploads/${folder}/${filename}`;

  if (env.API_BASE_URL) {
    const base = env.API_BASE_URL.replace(/\/+$/, '');
    const originBase = base.endsWith(apiPrefix) ? base.slice(0, -apiPrefix.length) : base;
    return { url: `${originBase}${relativePath}`, relativePath };
  }

  const forwardedProto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim();
  const forwardedHost = String(req.get('x-forwarded-host') || '').split(',')[0].trim();
  const host = forwardedHost || req.get('host') || 'localhost:5000';
  const isLocalHost = host.includes('localhost') || host.startsWith('127.0.0.1');
  const protocol = forwardedProto === 'https' || req.protocol === 'https' || !isLocalHost ? 'https' : 'http';

  return {
    url: `${protocol}://${host}${relativePath}`,
    relativePath,
  };
}
