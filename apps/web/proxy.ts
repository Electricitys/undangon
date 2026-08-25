// proxy.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * The one expensive, unauthenticated route on font-source.
 *
 * `GET /api/font/sync-fontsources` walks the entire Fontsource catalogue —
 * ~2,000 families — downloading and rendering each one. It takes minutes, needs
 * unbounded outbound network, and asks for no credentials. It exists to warm the
 * cache from a shell, and it must never be reachable from a browser.
 */
const FONT_SYNC_PATH = '/font/sync-fontsources';

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Intercept requests starting with /api/
  if (pathname.startsWith('/api/')) {
    const server = process.env.SERVER_URL;

    if (!server) {
      console.error('❌ Proxy Error: SERVER_URL environment variable is missing.');
      return NextResponse.next();
    }

    // Strip '/api' from the pathname to pass clean routes to the backend
    const remainingPath = pathname.replace(/^\/api/, '');
    const destinationUrl = `${server}${remainingPath}${search}`;

    // Dynamically forward traffic using runtime env
    return NextResponse.rewrite(new URL(destinationUrl, request.url));
  }

  /**
   * Font previews, same trick as `/api/*` above.
   *
   * The browser loads these as `<img src>`, so the URL has to be one it can
   * resolve. Serving them from this app's own origin means font-source needs no
   * public hostname, no DNS record and no certificate, and cannot be reached
   * except through here — and because the path is relative,
   * `NEXT_PUBLIC_FONT_SOURCE_URL` is the same value in every environment
   * instead of something baked per-image.
   */
  if (pathname.startsWith('/fonts/')) {
    const remainingPath = pathname.replace(/^\/fonts/, '');

    // Before anything else: never expose the catalogue-wide regenerate.
    if (remainingPath === FONT_SYNC_PATH || remainingPath.startsWith(`${FONT_SYNC_PATH}/`)) {
      return new NextResponse('Not Found', { status: 404 });
    }

    const fontSource = process.env.FONT_SOURCE_INTERNAL_URL;

    // Unset means font-source is not deployed. Fall through rather than
    // rewriting to `undefined/...`: the font picker already handles the absence
    // by rendering family names instead of thumbnails.
    if (!fontSource) return NextResponse.next();

    return NextResponse.rewrite(new URL(`${fontSource}${remainingPath}${search}`, request.url));
  }
}

// Strictly target the proxied prefixes for better performance
export const config = {
  matcher: ['/api/:path*', '/fonts/:path*'],
};
