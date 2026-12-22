const development = process.env.NODE_ENV === 'development';

/**
 * Public pages are static files, so they cannot carry a per-request nonce and allow inline scripts.
 * They never print anything a visitor wrote. The panel does, so it always passes a nonce.
 */
export function contentSecurityPolicy(nonce?: string) {
  const script = nonce ? `'self' 'nonce-${nonce}' 'strict-dynamic'` : "'self' 'unsafe-inline'";
  return [
    "default-src 'self'",
    `script-src ${script}${development ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${development ? ' ws:' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}
