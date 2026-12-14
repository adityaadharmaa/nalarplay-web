import { NextRequest, NextResponse } from 'next/server';

export function middleware(req: NextRequest) {
  const hostHeader = req.headers.get('host') || '';
  const hostname = hostHeader.split(':')[0].toLowerCase();
  const { pathname, search } = req.nextUrl;

  // Lewati rute internal Next.js, API lokal, auth callback, dan file statis
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/auth') ||
    pathname === '/favicon.ico' ||
    /\.[a-z0-9]+$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  // 1. Subdomain Admin: admin.nalarplay.tech -> /admin
  if (hostname === 'admin.nalarplay.tech') {
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      const cleanPath = pathname.replace(/^\/admin/, '') || '/';
      return NextResponse.redirect(new URL(`${cleanPath}${search}`, req.url), 308);
    }
    const rewritePath = pathname === '/' ? '/admin' : `/admin${pathname}`;
    return NextResponse.rewrite(new URL(`${rewritePath}${search}`, req.url));
  }

  // 2. Subdomain Developer: developer.nalarplay.tech -> /developer
  if (hostname === 'developer.nalarplay.tech') {
    if (pathname === '/developer' || pathname.startsWith('/developer/')) {
      const cleanPath = pathname.replace(/^\/developer/, '') || '/';
      return NextResponse.redirect(new URL(`${cleanPath}${search}`, req.url), 308);
    }
    const rewritePath = pathname === '/' ? '/developer' : `/developer${pathname}`;
    return NextResponse.rewrite(new URL(`${rewritePath}${search}`, req.url));
  }

  // 3. Domain Utama: nalarplay.tech/admin atau /developer -> redirect ke subdomain masing-masing
  if (hostname === 'nalarplay.tech' || hostname === 'www.nalarplay.tech') {
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      const subPath = pathname.replace(/^\/admin/, '') || '/';
      return NextResponse.redirect(
        new URL(`https://admin.nalarplay.tech${subPath}${search}`),
        308
      );
    }
    if (pathname === '/developer' || pathname.startsWith('/developer/')) {
      const subPath = pathname.replace(/^\/developer/, '') || '/';
      return NextResponse.redirect(
        new URL(`https://developer.nalarplay.tech${subPath}${search}`),
        308
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
