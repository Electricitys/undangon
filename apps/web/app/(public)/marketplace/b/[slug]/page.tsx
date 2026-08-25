import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { ArrowRightIcon, ShapesIcon } from "lucide-react";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import { Separator } from "@repo/ui/components/ui/separator";
import { PAYLOAD_TOKEN_KEY, blockRoleLabel } from "@/components/constants";
import { Header } from "@/components/pages/welcome/header";
import { Footer } from "@/components/pages/welcome/footer";
import { SITE_URL } from "@/components/pages/legal/legal-meta";
import { fetchMarketplaceListing } from "@/components/pages/public/marketplace-data";
import { priceLabel } from "@/components/pages/marketplace/listing-card";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { slug } = await params;
  const listing = await fetchMarketplaceListing(slug, "block");
  if (!listing) return { title: "Block not found" };

  const description =
    listing.description ??
    `A ready-made ${blockRoleLabel(listing.role).toLowerCase()} section you can drop into any invitation.`;

  return {
    title: listing.title,
    description,
    alternates: { canonical: `${SITE_URL}/marketplace/b/${slug}` },
    openGraph: {
      title: `${listing.title} · Undangon`,
      description,
      url: `${SITE_URL}/marketplace/b/${slug}`,
      siteName: "Undangon",
      type: "website",
      ...(listing.thumbnailUrl
        ? { images: [{ url: `${SITE_URL}${listing.thumbnailUrl}` }] }
        : {}),
    },
  };
}

/**
 * A block's own page.
 *
 * The difference from a template's page is the one that shaped the whole feature:
 * there is **no live preview link**, because a block is a section and has no page
 * of its own to render. What a buyer sees is the cover the designer chose — which
 * is why the listing validator refuses a submission without one.
 *
 * It also does not show a "buy" button that leads anywhere clever. Blocks are
 * bought where they are used, inside the editor, so the call to action here is to
 * open the editor and find it in the Library panel. Pretending otherwise would
 * mean a second purchase path to keep in step with the first.
 */
export default async function BlockListingPage({ params }: { params: Params }) {
  const { slug } = await params;
  const [listing, cookieStore] = await Promise.all([
    fetchMarketplaceListing(slug, "block"),
    cookies(),
  ]);

  // 404 covers "not listed" as well as "does not exist" — the endpoint does not
  // distinguish them, and neither should this page.
  if (!listing) notFound();

  const token = cookieStore.get(PAYLOAD_TOKEN_KEY);
  const image = listing.thumbnailUrl ?? listing.coverUrl;

  return (
    <div className="bg-background min-h-screen">
      <Header isAuth={!!token?.value} />

      <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <Button asChild variant="ghost" size="sm" className="mb-6 -ml-2">
          <Link href="/marketplace?type=blocks">← All blocks</Link>
        </Button>

        <div className="grid gap-10 lg:grid-cols-[3fr_2fr]">
          <div className="bg-muted overflow-hidden rounded-xl border">
            <AspectRatio ratio={4 / 3}>
              {image ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={image}
                  alt={listing.title}
                  className="size-full object-contain"
                  style={{ backgroundImage: "var(--srg-bg-checker)" }}
                />
              ) : (
                <div className="text-muted-foreground flex h-full items-center justify-center">
                  <ShapesIcon className="size-8" />
                </div>
              )}
            </AspectRatio>
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{blockRoleLabel(listing.role)}</Badge>
              {listing.model === "included" && (
                <Badge variant="secondary">Included with a plan</Badge>
              )}
            </div>

            <h1 className="text-foreground mt-4 text-3xl font-bold text-balance">
              {listing.title}
            </h1>

            {listing.designer && (
              <p className="text-muted-foreground mt-2 text-sm">
                by {listing.designer.displayName}
              </p>
            )}

            <p className="mt-6 text-2xl font-semibold">{priceLabel(listing)}</p>

            {listing.description && (
              <p className="text-muted-foreground mt-4 text-pretty">
                {listing.description}
              </p>
            )}

            <Separator className="my-6" />

            <p className="text-muted-foreground text-sm text-pretty">
              Blocks are used where you design. Open any invitation in the editor,
              find this one in the <span className="font-medium">Library</span> panel,
              and drag it in — you can buy it right there without leaving your work.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild>
                <Link
                  href={
                    token?.value
                      ? "/invitations"
                      : `/register?to=${encodeURIComponent(`/marketplace/b/${slug}`)}`
                  }
                >
                  {token?.value ? "Open the editor" : "Create an account"}
                  <ArrowRightIcon className="size-4" />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/marketplace?type=blocks">Browse more blocks</Link>
              </Button>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
