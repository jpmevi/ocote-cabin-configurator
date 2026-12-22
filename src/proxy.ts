import { NextResponse, type NextRequest } from 'next/server';
import { contentSecurityPolicy } from './security';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === '/') {
    const first = request.headers.get('accept-language')?.trim().toLowerCase() ?? '';
    const response = NextResponse.redirect(new URL(first.startsWith('es') ? '/es' : '/en', request.url));
    response.headers.set('Vary', 'Accept-Language');
    return response;
  }
  const policy = contentSecurityPolicy(btoa(crypto.randomUUID()));
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

export const config = { matcher: ['/', '/(en|es)/panel/:path*'] };
