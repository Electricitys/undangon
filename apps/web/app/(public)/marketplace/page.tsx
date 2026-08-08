import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { PAYLOAD_TOKEN_KEY, TEMPLATE_CATEGORY_OPTIONS } from "@/components/constants";
import { Header } from "@/components/pages/welcome/header";
import { Footer } from "@/components/pages/welcome/footer";
import { Button } from "@repo/ui/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { SITE_URL } from "@/components/pages/legal/legal-meta";
import { fetchMarketplace } from "@/components/pages/public/marketplace-data";
import { ListingCard } from "@/components/pages/marketplace/listing-card";

const description =
  "Browse invitation templates from independent designers. Start free, or buy a premium design outright — every template is editable in the browser.";

export const metadata: Metadata = {
  title: "Template marketplace",
  description,
  alternates: { canonical: `${SITE_URL}/marketplace` },
  openGraph: {
    title: "Template marketplace · Undangon",
    description,
    url: `${SITE_URL}/marketplace`,
    siteName: "Undangon",
    type: "website",
  },
};

const MODELS = [
  { label: "All", value: "all" },
  { label: "Free", value: "free" },
  { label: "With a plan", value: "included" },
  { label: "Buy once", value: "exclusive" },
];

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/**
 * The public shop window — server-rendered and indexable.
 *
 * Deliberately not the signed-in `/catalog`. That page is a working surface: it is
 * space-scoped and its primary action is *use this now*. This one is a storefront a
 * stranger can be linked to, so it renders as HTML with no session, filters through
 * the URL (shareable, crawlable) rather than client state, and every card leads to a
 * detail page rather than straight into the app.
 *
 * `/t/[slug]` stays disallowed in robots — it is the raw render, not a page with
 * anything to rank for.
 */
export default async function MarketplacePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const category = first(params.category) ?? "all";
  const model = first(params.model) ?? "all";
  const search = first(params.search);
  const page = Number(first(params.page)) || 1;

  const [cookieStore, result] = await Promise.all([
    cookies(),
    fetchMarketplace({ category, model, search, page }),
  ]);
  const token = cookieStore.get(PAYLOAD_TOKEN_KEY);

  /** Preserves the other filters when one changes — the URL is the state. */
  const hrefWith = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const merged = { category, model, search, ...patch };
    for (const [key, value] of Object.entries(merged)) {
      if (value && value !== "all") next.set(key, value);
    }
    const qs = next.toString();
    return `/marketplace${qs ? `?${qs}` : ""}`;
  };

  const tabs = [{ label: "All", value: "all" }, ...TEMPLATE_CATEGORY_OPTIONS];

  return (
    <div className="bg-background min-h-screen">
      <Header isAuth={!!token?.value} />

      <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2">
            <span className="bg-primary h-1.5 w-1.5 rounded-full" />
            <span className="text-muted-foreground text-sm font-medium tracking-wider uppercase">
              Marketplace
            </span>
          </div>
          <h1 className="text-foreground text-3xl font-bold text-balance md:text-5xl">
            Templates by designers who do this for a living
          </h1>
          <p className="text-muted-foreground mt-5 text-lg text-pretty">
            Pick a design, fill in a form, publish a link. Free templates need only
            an account; premium ones are bought once and yours to edit.
          </p>
        </div>

        {/* Filters are links, not state — so a filtered shop is shareable. */}
        <nav aria-label="Filter by event" className="mt-10 flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <Button
              key={tab.value}
              asChild
              size="sm"
              variant={category === tab.value ? "default" : "outline"}
            >
              <Link href={hrefWith({ category: tab.value, page: undefined })}>
                {tab.label}
              </Link>
            </Button>
          ))}
        </nav>

        <nav aria-label="Filter by price" className="mt-3 flex flex-wrap gap-2">
          {MODELS.map((option) => (
            <Button
              key={option.value}
              asChild
              size="sm"
              variant={model === option.value ? "secondary" : "ghost"}
            >
              <Link href={hrefWith({ model: option.value, page: undefined })}>
                {option.label}
              </Link>
            </Button>
          ))}
        </nav>

        {result.docs.length === 0 ? (
          <Empty className="mt-16">
            <EmptyHeader>
              <EmptyTitle>Nothing here yet</EmptyTitle>
              <EmptyDescription>
                {category === "all" && model === "all" && !search
                  ? "No templates have been listed for sale yet. Check back soon."
                  : "No templates match that filter — try a different event or price."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <p className="text-muted-foreground mt-10 text-sm">
              {result.totalDocs} template{result.totalDocs === 1 ? "" : "s"}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-4">
              {result.docs.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>

            {result.totalPages > 1 && (
              <nav
                aria-label="Pagination"
                className="mt-12 flex items-center justify-center gap-3"
              >
                {result.page > 1 && (
                  <Button asChild variant="outline">
                    <Link href={hrefWith({ page: String(result.page - 1) })}>
                      Previous
                    </Link>
                  </Button>
                )}
                <span className="text-muted-foreground text-sm">
                  Page {result.page} of {result.totalPages}
                </span>
                {result.hasNextPage && (
                  <Button asChild variant="outline">
                    <Link href={hrefWith({ page: String(result.page + 1) })}>Next</Link>
                  </Button>
                )}
              </nav>
            )}
          </>
        )}

        <section className="bg-card mt-20 rounded-2xl border p-8">
          <h2 className="text-xl font-semibold">Design templates? Sell them here.</h2>
          <p className="text-muted-foreground mt-2 max-w-2xl text-pretty">
            Build in the same editor your customers use, set your own price, and keep
            the majority of every sale. Listings are reviewed before they go live.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/register">Start designing</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/pricing">See designer plans</Link>
            </Button>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
