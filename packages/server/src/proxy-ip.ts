import { isIP } from 'node:net';

/**
 * Resolves the client IP from a request socket and optional X-Forwarded-For header.
 *
 * - If the immediate peer is NOT in `trustedProxies`, `X-Forwarded-For` is ignored
 *   and the normalized peer IP is returned.
 * - If the immediate peer IS in `trustedProxies`, `X-Forwarded-For` must be present,
 *   contain only valid IP tokens, and resolve (walking right-to-left skipping trusted
 *   proxies) to a valid non-trusted client IP. Otherwise returns `null` (fail closed).
 */
export function resolveClientIp(
  remoteAddress: string | undefined,
  xForwardedFor: string | undefined,
  trustedProxies?: ReadonlySet<string> | readonly string[]
): string | null {
  const peer = (remoteAddress ?? 'unknown').replace(/^::ffff:/, '');
  const trusted = new Set<string>();
  if (trustedProxies) {
    for (const entry of trustedProxies) {
      const normalized = entry.trim().replace(/^::ffff:/, '');
      if (normalized) trusted.add(normalized);
    }
  }

  if (!trusted.has(peer)) {
    return peer;
  }

  if (typeof xForwardedFor !== 'string' || !xForwardedFor.trim()) {
    return null;
  }

  const parts = xForwardedFor.split(',').map((part) => part.trim().replace(/^::ffff:/, ''));
  if (parts.length === 0 || parts.some((part) => !part || !isIP(part))) {
    return null;
  }

  for (let i = parts.length - 1; i >= 0; i--) {
    const candidate = parts[i]!;
    if (!trusted.has(candidate)) {
      return candidate;
    }
  }

  return null;
}
