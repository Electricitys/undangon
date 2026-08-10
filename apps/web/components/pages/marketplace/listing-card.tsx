import Link from "next/link";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { Badge } from "@repo/ui/components/ui/badge";
import {
  blockRoleLabel,
  formatPrice,
  templateCategoryLabel,
} from "@/components/constants";
import type { MarketplaceListing } from "@/components/pages/public/marketplace-data";

/** How a listing's terms read to a buyer, in one phrase. */
export const priceLabel = (listing: MarketplaceListing): string => {
  if (listing.model === "exclusive") {
    return formatPrice(listing.priceCents, listing.currency);
  }
  return listing.model === "included" ? "With a paid plan" : "Free";
};

const PLACEHOLDER = "https://placehold.co/384x480.webp?text=No+preview+yet";

/**
 * Where a listing's own page lives.
 *
 * Short kind prefixes rather than one flat namespace, because slugs are unique
 * per collection and a template, a block and a pack could all legitimately be
 * called "midnight-garden".
 */
export const listingHref = (listing: MarketplaceListing): string =>
  listing.kind === "block"
    ? `/marketplace/b/${listing.slug}`
    : listing.kind === "block-pack"
      ? `/marketplace/p/${listing.slug}`
      : `/marketplace/${listing.slug}`;

/** The one line under the title, whichever kind this is. */
export const listingSubtitle = (listing: MarketplaceListing): string =>
  listing.kind === "block"
    ? blockRoleLabel(listing.role)
    : listing.kind === "block-pack"
      ? `${listing.blockCount ?? 0} blocks`
      : templateCategoryLabel(listing.category ?? undefined);

/**
 * One item in the shop window.
 *
 * A server component with no interactivity on purpose — the marketplace index is
 * the page most likely to be crawled and shared, so it should render as HTML and
 * not wait on a bundle. The whole card is one link; the price sits with the title
 * rather than on the image, because a badge over a thumbnail is the first thing
 * lost on a small screen.
 */
export function ListingCard({ listing }: { listing: MarketplaceListing }) {
  const href = listingHref(listing);
  // The API returns a root-relative upload path, which the browser resolves
  // against this origin — and `/api/*` is proxied here, so no host is needed. The
  // signed-in catalog prefixes `useOrigin()` for the same URLs; it does not have to.
  const thumbnail = listing.thumbnailUrl ?? PLACEHOLDER;

  return (
    <Link
      href={href}
      className="group focus-visible:ring-ring flex flex-col rounded-xl focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
    >
      <div className="bg-muted overflow-hidden rounded-xl border">
        <AspectRatio ratio={4 / 3}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={thumbnail}
            alt={listing.title}
            loading="lazy"
            className="size-full object-contain transition group-hover:scale-[1.02]"
            style={{ backgroundImage: "var(--srg-bg-checker)" }}
          />
        </AspectRatio>
      </div>

      <div className="grow pt-3">
        <div className="flex items-start justify-between gap-3">
          <p className="font-medium leading-snug group-hover:underline">
            {listing.title}
          </p>
          <p className="shrink-0 text-sm font-semibold whitespace-nowrap">
            {priceLabel(listing)}
          </p>
        </div>

        <p className="text-muted-foreground mt-1 text-xs">
          {listingSubtitle(listing)}
          {listing.designer && <> · by {listing.designer.displayName}</>}
        </p>

        {listing.description && (
          <p className="text-muted-foreground mt-2 line-clamp-2 text-sm">
            {listing.description}
          </p>
        )}
      </div>

      {listing.model === "included" && (
        <Badge variant="secondary" className="mt-2 w-fit">
          Included with a plan
        </Badge>
      )}
    </Link>
  );
}
