import { NextRequest } from "next/server";
import QRCode from "qrcode";
import { invitationUrl, requestOrigin } from "@/components/pages/public/request-origin";

/**
 * The QR a guest shows at the door: an SVG encoding their own personalised link.
 *
 * **Stateless by design — this route never touches the database.** It takes the
 * slug and the code from the path and encodes the URL they compose, so it cannot
 * be used as an existence oracle: a made-up code renders a perfectly valid QR
 * that simply resolves to nothing when scanned. That is also why it is not an
 * open `?data=` encoder, which would let anyone render arbitrary QR images on our
 * infrastructure.
 *
 * It reveals nothing new either way. Anyone holding the code already has the
 * capability the QR encodes; this only changes its shape from text to pixels.
 *
 * SVG rather than PNG because it prints at any size and costs no raster memory —
 * a host printing three hundred of these on one sheet is the expected use.
 */
export const dynamic = "force-dynamic";

const MAX_CODE = 64;

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string; code: string }> },
) {
  const { slug, code } = await params;

  // Bounded so a long path cannot turn into an expensive encode. The real codes
  // are 12 characters.
  if (!code || code.length > MAX_CODE || !slug || slug.length > 200) {
    return new Response("Not found", { status: 404 });
  }

  const target = invitationUrl(await requestOrigin(), slug, code);

  const svg = await QRCode.toString(target, {
    type: "svg",
    margin: 1,
    // High correction, because these get printed small, folded into a booklet,
    // and scanned across a table in poor light.
    errorCorrectionLevel: "H",
  });

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      // Immutable in practice — a code's QR never changes — but private, because
      // the URL itself carries a capability and must not sit in a shared cache.
      "Cache-Control": "private, max-age=86400",
      // Belt and braces beside `app/robots.ts`.
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
