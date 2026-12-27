import { Request } from 'express';

export function hostnameFromUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isLoopbackHost(host?: string | null): boolean {
  if (!host) return false;
  let clean = host.trim().toLowerCase();
  if (clean.startsWith('[') && clean.includes(']')) {
    clean = clean.slice(1, clean.indexOf(']'));
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(clean)) {
    clean = clean.replace(/:\d+$/, '');
  }
  if (clean.startsWith('::ffff:')) {
    clean = clean.slice('::ffff:'.length);
  }
  return clean === 'localhost' || clean === '127.0.0.1' || clean === '::1';
}

export function isPrivateLanHost(host?: string | null): boolean {
  if (!host) return false;
  const clean = host.replace(/^\[|\]$/g, '').toLowerCase();
  return (
    /^10\.\d+\.\d+\.\d+$/.test(clean) ||
    /^192\.168\.\d+\.\d+$/.test(clean) ||
    /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(clean)
  );
}

export function isAllowedCorsOrigin(origin?: string): boolean {
  if (!origin) return true;
  const host = hostnameFromUrl(origin);
  if (!host) return false;
  return isLoopbackHost(host) || isPrivateLanHost(host);
}

export function clientAddress(req: Request): string {
  const raw = req.socket.remoteAddress || req.ip || '';
  return raw.replace(/^::ffff:/, '');
}

export function isLoopbackRequest(req: Request): boolean {
  return isLoopbackHost(clientAddress(req));
}

export function requestOriginHost(req: Request): string | null {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  const referer = typeof req.headers.referer === 'string' ? req.headers.referer : '';
  return hostnameFromUrl(origin) || hostnameFromUrl(referer);
}

export function isLanBrowserRequest(req: Request): boolean {
  const originHost = requestOriginHost(req);
  if (originHost && !isLoopbackHost(originHost)) return true;
  return !isLoopbackRequest(req);
}
