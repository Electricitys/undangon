import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import {
  BLOCK_ROLE_LABELS,
  PAYLOAD_TOKEN_KEY,
  TEMPLATE_CATEGORY_OPTIONS,
} from "@/components/constants";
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
import {
  fetchMarketplace,
  KIND_PARAMS,
} from "@/components/pages/public/marketplace-data";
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

/**
 * One shop, three kinds.
 *
 * A `?type=` facet rather than three sections, because a buyer arrives wanting a
 * *look* and not a taxonomy — and because the three feeds share every other
 * filter, every card and the whole crawlable-URL arrangement. Whole templates
 * lead, since that is still how most people start.
 */
const TYPES = [
  { label: "Templates", value: "templates", noun: "template" },
  { label: "Blocks", value: "blocks", noun: "block" },
  { label: "Packs", value: "packs", noun: "pack" },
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
  const type = first(params.type) ?? "templates";
  const kind = KIND_PARAMS[type] ?? "template";
  const activeType = TYPES.find((entry) => entry.value === type) ?? TYPES[0]!;
  const category = first(params.category) ?? "all";
  const role = first(params.role) ?? "all";
  const model = first(params.model) ?? "all";
  const search = first(params.search);
  const page = Number(first(params.page)) || 1;

  const [cookieStore, result] = await Promise.all([
    cookies(),
    fetchMarketplace({ kind, category, role, model, search, page }),
  ]);
  const token = cookieStore.get(PAYLOAD_TOKEN_KEY);

  /** Preserves the other filters when one changes — the URL is the state. */
  const hrefWith = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const merged = { type, category, role, model, search, ...patch };
    for (const [key, value] of Object.entries(merged)) {
      // `templates` is the default feed, so it stays out of the URL — the
      // canonical shop link has no query string at all.
      if (value && value !== "all" && !(key === "type" && value === "templates")) {
        next.set(key, value);
      }
    }
    const qs = next.toString();
    return `/marketplace${qs ? `?${qs}` : ""}`;
  };

  // Only one of these two facets is meaningful at a time, which is why the
  // markup below picks rather than showing both greyed out.
  const categoryTabs = [{ label: "All", value: "all" }, ...TEMPLATE_CATEGORY_OPTIONS];
  const roleTabs = [
    { label: "All", value: "all" },
    ...Object.entries(BLOCK_ROLE_LABELS)
      .filter(([value]) => value !== "other")
      .map(([value, label]) => ({ label, value })),
  ];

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
            Designs by people who do this for a living
          </h1>
          <p className="text-muted-foreground mt-5 text-lg text-pretty">
            Take a whole template, or mix and match single sections — a cover from
            one designer, an RSVP from another. Free ones need only an account;
            premium ones are bought once and yours to edit.
          </p>
        </div>

        {/* Filters are links, not state — so a filtered shop is shareable. */}
        <nav aria-label="Filter by kind" className="mt-10 flex flex-wrap gap-2">
          {TYPES.map((entry) => (
            <Button
              key={entry.value}
              asChild
              size="sm"
              variant={type === entry.value ? "default" : "outline"}
            >
              <Link
                href={hrefWith({
                  type: entry.value,
                  // The other kind's facet means nothing here; carrying it over
                  // would show a filtered-looking page that filtered nothing.
                  category: undefined,
                  role: undefined,
                  page: undefined,
                })}
              >
                {entry.label}
              </Link>
            </Button>
          ))}
        </nav>

        {type !== "packs" && (
          <nav
            aria-label={type === "blocks" ? "Filter by section" : "Filter by event"}
            className="mt-3 flex flex-wrap gap-2"
          >
            {(type === "blocks" ? roleTabs : categoryTabs).map((tab) => (
              <Button
                key={tab.value}
                asChild
                size="sm"
                variant={
                  (type === "blocks" ? role : category) === tab.value
                    ? "secondary"
                    : "ghost"
                }
              >
                <Link
                  href={hrefWith(
                    type === "blocks"
                      ? { role: tab.value, page: undefined }
                      : { category: tab.value, page: undefined },
                  )}
                >
                  {tab.label}
                </Link>
              </Button>
            ))}
          </nav>
        )}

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
                {category === "all" && role === "all" && model === "all" && !search
                  ? `No ${activeType.noun}s have been listed for sale yet. Check back soon.`
                  : `No ${activeType.noun}s match that filter — try a different one.`}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <p className="text-muted-foreground mt-10 text-sm">
              {result.totalDocs} {activeType.noun}
              {result.totalDocs === 1 ? "" : "s"}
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
          <h2 className="text-xl font-semibold">Design invitations? Sell them here.</h2>
          <p className="text-muted-foreground mt-2 max-w-2xl text-pretty">
            Sell whole templates, single sections, or a matching set as a pack. Build
            in the same editor your customers use, set your own price, and keep the
            majority of every sale. Listings are reviewed before they go live.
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
