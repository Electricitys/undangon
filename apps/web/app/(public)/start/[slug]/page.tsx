import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { ArrowLeftIcon } from "lucide-react";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { Badge } from "@repo/ui/components/ui/badge";
import { PAYLOAD_TOKEN_KEY, templateCategoryLabel } from "@/components/constants";
import { Header } from "@/components/pages/welcome/header";
import {
  fetchMarketplaceContentFields,
  fetchMarketplaceListing,
} from "@/components/pages/public/marketplace-data";
import { OnboardingForm } from "@/components/pages/start/onboarding-form";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<{ resume?: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { slug } = await params;
  const listing = await fetchMarketplaceListing(slug);
  return {
    title: listing ? `Start with ${listing.title}` : "Start your invitation",
    // A funnel step, not content: robots.ts disallows /start/ too, and the
    // sitemap omits it. `follow` keeps the links back to the listing crawlable.
    robots: { index: false, follow: true },
  };
}

/**
 * The anonymous onboarding form — the step between the public catalog and
 * registration.
 *
 * A visitor lands here from a listing's CTA, fills in the designer's content
 * fields (rendered from `GET /templates/marketplace/:slug/content-fields` —
 * never the project JSON), and only on "Create my invitation" is asked to make
 * an account. The URL is its own resume target, the `/join/[code]` pattern:
 * registration returns here with `?resume=1` and the form finishes the job.
 *
 * Priced rows (`exclusive` legacy listings) are redirected to the listing page,
 * where the purchase flow lives — a bait form for a template that then demands
 * payment at the end is a trap, not a funnel.
 */
export default async function StartPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const [{ resume }, listing, contentFields, cookieStore] = await Promise.all([
    searchParams,
    fetchMarketplaceListing(slug),
    fetchMarketplaceContentFields(slug),
    cookies(),
  ]);

  // Both endpoints 404 an unlisted slug identically to an unknown one.
  if (!listing || !contentFields) notFound();
  if (contentFields.model === "exclusive") redirect(`/marketplace/${slug}`);

  const isAuth = !!cookieStore.get(PAYLOAD_TOKEN_KEY)?.value;

  return (
    <div className="bg-background min-h-screen">
      <Header isAuth={isAuth} />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <nav className="mb-8">
          <Link
            href={`/marketplace/${slug}`}
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
          >
            <ArrowLeftIcon className="size-3.5" /> Back to the template
          </Link>
        </nav>

        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          {/* What they picked — kept in view the whole way through. */}
          <aside className="lg:sticky lg:top-8 lg:self-start">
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
            <div className="mt-4">
              <Badge variant="secondary">
                {templateCategoryLabel(listing.category)}
              </Badge>
              <h1 className="mt-2 text-xl font-bold text-balance">
                {listing.title}
              </h1>
              {listing.designer && (
                <p className="text-muted-foreground mt-1 text-sm">
                  by{" "}
                  <span className="text-foreground font-medium">
                    {listing.designer.displayName}
                  </span>
                </p>
              )}
              <p className="text-muted-foreground mt-3 text-sm text-pretty">
                Fill in your details and this design becomes your invitation —
                you can change anything about it afterwards.
              </p>
            </div>
          </aside>

          <div>
            <OnboardingForm
              template={contentFields}
              isAuth={isAuth}
              resume={resume === "1"}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
