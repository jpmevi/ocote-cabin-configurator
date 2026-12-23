import type { NextConfig } from 'next';
import { contentSecurityPolicy } from './src/security';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false, inlineCss: true },
  images: { formats: ['image/avif', 'image/webp'] },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
      // Stills keep their name, so browsers reuse them for a day and refresh them in the background.
      { source: '/stills/:file', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=2592000' }] },
      // The panel gets a stricter policy, with a nonce per request, from src/proxy.ts.
      { source: '/((?!(?:en|es)/panel).*)', headers: [{ key: 'Content-Security-Policy', value: contentSecurityPolicy() }] },
    ];
  },
};

export default nextConfig;
