import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { ArrowRightIcon, CheckIcon, ExternalLinkIcon } from "lucide-react";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import { Separator } from "@repo/ui/components/ui/separator";
import { PAYLOAD_TOKEN_KEY, templateCategoryLabel } from "@/components/constants";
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
  const listing = await fetchMarketplaceListing(slug);
  if (!listing) return { title: "Template not found" };

  const description =
    listing.description ??
    `A ${templateCategoryLabel(listing.category).toLowerCase()} invitation template you can edit in the browser.`;

  return {
    title: listing.title,
    description,
    alternates: { canonical: `${SITE_URL}/marketplace/${slug}` },
    openGraph: {
      title: `${listing.title} · Undangon`,
      description,
      url: `${SITE_URL}/marketplace/${slug}`,
      siteName: "Undangon",
      type: "website",
      ...(listing.thumbnailUrl
        ? { images: [{ url: `${SITE_URL}${listing.thumbnailUrl}` }] }
        : {}),
    },
  };
}

/**
 * A listing's own page — the thing a designer shares and a search engine ranks.
 *
 * It shows everything about the template except the template: metadata, price,
 * terms and attribution come from `/templates/marketplace/:slug`, which
 * deliberately does not return the project JSON. Seeing the design is what the
 * thumbnail and the *live preview* link are for, and the preview renders
 * server-side at `/t/[slug]` so the JSON still never reaches a browser.
 *
 * Every call to action routes through the app rather than pretending to be a
 * checkout: there is no gateway, so "buy" means signing in and recording an order.
 */
export default async function MarketplaceListingPage({ params }: { params: Params }) {
  const { slug } = await params;
  const [listing, cookieStore] = await Promise.all([
    fetchMarketplaceListing(slug),
    cookies(),
  ]);

  // 404 covers "not listed" as well as "does not exist" — the endpoint does not
  // distinguish them, and neither should this page.
  if (!listing) notFound();

  const isAuth = !!cookieStore.get(PAYLOAD_TOKEN_KEY)?.value;
  const paid = listing.model === "exclusive";
  const included = listing.model === "included";

  /**
   * Signed out, a free or included template goes straight to the onboarding
   * form at `/start/[slug]` — fill in your details first, register when you
   * submit. Only the priced legacy rows still start at login, because their
   * purchase flow lives in the panel's `UseTemplateDialog` and must not be
   * duplicated anonymously. Signed in, `/catalog` is where the entitlement is
   * actually resolved and the invitation created — this page has no session and
   * must not guess whether the visitor already owns it.
   */
  const primaryHref = isAuth
    ? `/catalog?template=${listing.id}`
    : paid
      ? `/login?to=${encodeURIComponent(`/catalog?template=${listing.id}`)}`
      : `/start/${slug}`;

  const primaryLabel = paid
    ? "Buy this template"
    : isAuth && included
      ? "Use with your plan"
      : "Create your invitation";

  return (
    <div className="bg-background min-h-screen">
      <Header isAuth={isAuth} />

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <nav className="text-muted-foreground mb-8 text-sm">
          <Link href="/marketplace" className="hover:text-foreground">
            Marketplace
          </Link>
          <span className="mx-2">/</span>
          <Link
            href={`/marketplace?category=${listing.category}`}
            className="hover:text-foreground"
          >
            {templateCategoryLabel(listing.category)}
          </Link>
        </nav>

        <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr]">
          {/* Preview -------------------------------------------------- */}
          <div>
            <div className="bg-muted overflow-hidden rounded-xl border">
              <AspectRatio ratio={4 / 3}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    listing.thumbnailUrl ??
                    "https://placehold.co/1024x768.webp?text=No+preview+yet"
                  }
                  alt={listing.title}
                  className="size-full object-contain"
                  style={{ backgroundImage: "var(--srg-bg-checker)" }}
                />
              </AspectRatio>
            </div>

            {listing.slug && (
              <Button asChild variant="outline" size="sm" className="mt-4">
                <Link href={`/t/${listing.slug}`} target="_blank" rel="noopener">
                  Open live preview <ExternalLinkIcon className="size-3.5" />
                </Link>
              </Button>
            )}
          </div>

          {/* Terms ---------------------------------------------------- */}
          <div>
            <Badge variant="secondary">
              {templateCategoryLabel(listing.category)}
            </Badge>

            <h1 className="mt-3 text-3xl font-bold text-balance">{listing.title}</h1>

            {listing.designer && (
              <p className="text-muted-foreground mt-2 text-sm">
                by <span className="text-foreground font-medium">{listing.designer.displayName}</span>
              </p>
            )}

            <p className="mt-6 text-3xl font-semibold">{priceLabel(listing)}</p>
            {paid && (
              <p className="text-muted-foreground mt-1 text-sm">
                One-time purchase. Yours to edit and re-publish as often as you like.
              </p>
            )}
            {included && (
              // Launch-offer wording: the seeded Free plan currently grants
              // marketplace access, so "paid plan" would misstate the gate. If
              // the offer ends (operator unchecks it on the Free plan row),
              // this line must go back to naming a paid plan — same rule as
              // the pricing page's bullet.
              <p className="text-muted-foreground mt-1 text-sm">
                Included with every plan — free while the launch offer runs.
              </p>
            )}

            <div className="mt-6 flex flex-col gap-2">
              <Button asChild size="lg">
                <Link href={primaryHref}>
                  {primaryLabel} <ArrowRightIcon className="size-4" />
                </Link>
              </Button>
              {!isAuth && (
                <p className="text-muted-foreground text-center text-xs">
                  {paid
                    ? "You will be asked to sign in first."
                    : "Fill in your details first — sign up when you're ready."}
                </p>
              )}
            </div>

            {listing.description && (
              <>
                <Separator className="my-6" />
                <p className="text-muted-foreground text-pretty">{listing.description}</p>
              </>
            )}

            <Separator className="my-6" />

            <h2 className="text-sm font-medium">What you get</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                "The full design, copied into your own invitation",
                "A plain form for the names, dates and photos — no drag-and-drop needed",
                "The visual editor, if you do want to change the design",
                "A shareable link that stays the same when you edit",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckIcon className="text-primary mt-0.5 size-4 shrink-0" />
                  <span className="text-muted-foreground">{item}</span>
                </li>
              ))}
            </ul>

            <p className="text-muted-foreground mt-6 text-xs">
              {paid ? (
                <>
                  Paid by bank transfer and activated once confirmed — see the{" "}
                  <Link href="/refund-policy" className="underline">
                    refund policy
                  </Link>
                  .
                </>
              ) : (
                <>
                  Using a template copies it — later changes by the designer never
                  disturb an invitation you have already published.
                </>
              )}
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
