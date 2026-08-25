import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { ArrowRightIcon, PackageIcon } from "lucide-react";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import { Separator } from "@repo/ui/components/ui/separator";
import { PAYLOAD_TOKEN_KEY, blockRoleLabel } from "@/components/constants";
import { Header } from "@/components/pages/welcome/header";
import { Footer } from "@/components/pages/welcome/footer";
import { SITE_URL } from "@/components/pages/legal/legal-meta";
import { fetchMarketplacePack } from "@/components/pages/public/marketplace-data";
import {
  listingHref,
  priceLabel,
} from "@/components/pages/marketplace/listing-card";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { slug } = await params;
  const pack = await fetchMarketplacePack(slug);
  if (!pack) return { title: "Pack not found" };

  const description =
    pack.description ??
    `A matching set of ${pack.blocks?.length ?? 0} invitation sections, in one style.`;

  return {
    title: pack.title,
    description,
    alternates: { canonical: `${SITE_URL}/marketplace/p/${slug}` },
    openGraph: {
      title: `${pack.title} · Undangon`,
      description,
      url: `${SITE_URL}/marketplace/p/${slug}`,
      siteName: "Undangon",
      type: "website",
      ...(pack.coverUrl ? { images: [{ url: `${SITE_URL}${pack.coverUrl}` }] } : {}),
    },
  };
}

/**
 * A pack's own page.
 *
 * Unlike a block or a template, this page **lists its contents** — that is what
 * is being bought, and a bundle whose contents are hidden is not a bundle. Every
 * member goes through the same anonymous projection as a standalone listing, so
 * showing them leaks no fragment and no team id.
 *
 * Buying still happens in the editor, for the same reason blocks do: there is one
 * purchase path, and it is the one next to the work.
 */
export default async function PackListingPage({ params }: { params: Params }) {
  const { slug } = await params;
  const [pack, cookieStore] = await Promise.all([
    fetchMarketplacePack(slug),
    cookies(),
  ]);

  if (!pack) notFound();

  const token = cookieStore.get(PAYLOAD_TOKEN_KEY);
  const members = pack.blocks ?? [];

  return (
    <div className="bg-background min-h-screen">
      <Header isAuth={!!token?.value} />

      <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <Button asChild variant="ghost" size="sm" className="mb-6 -ml-2">
          <Link href="/marketplace?type=packs">← All packs</Link>
        </Button>

        <div className="grid gap-10 lg:grid-cols-[3fr_2fr]">
          <div className="bg-muted overflow-hidden rounded-xl border">
            <AspectRatio ratio={4 / 3}>
              {pack.coverUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={pack.coverUrl}
                  alt={pack.title}
                  className="size-full object-contain"
                  style={{ backgroundImage: "var(--srg-bg-checker)" }}
                />
              ) : (
                <div className="text-muted-foreground flex h-full items-center justify-center">
                  <PackageIcon className="size-8" />
                </div>
              )}
            </AspectRatio>
          </div>

          <div>
            <Badge variant="outline">{members.length} blocks</Badge>

            <h1 className="text-foreground mt-4 text-3xl font-bold text-balance">
              {pack.title}
            </h1>

            {pack.designer && (
              <p className="text-muted-foreground mt-2 text-sm">
                by {pack.designer.displayName}
              </p>
            )}

            <p className="mt-6 text-2xl font-semibold">{priceLabel(pack)}</p>

            {pack.description && (
              <p className="text-muted-foreground mt-4 text-pretty">
                {pack.description}
              </p>
            )}

            <Separator className="my-6" />

            <p className="text-muted-foreground text-sm text-pretty">
              Buy the pack once and every block in it is yours, in any invitation in
              your space. If the designer adds a block later, you get that too.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild>
                <Link
                  href={
                    token?.value
                      ? "/invitations"
                      : `/register?to=${encodeURIComponent(`/marketplace/p/${slug}`)}`
                  }
                >
                  {token?.value ? "Open the editor" : "Create an account"}
                  <ArrowRightIcon className="size-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>

        {members.length > 0 && (
          <section className="mt-16">
            <h2 className="text-xl font-semibold">What is in this pack</h2>
            <div className="mt-6 grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-4">
              {members.map((block) => (
                <Link
                  key={block.id}
                  href={listingHref(block)}
                  className="group flex flex-col"
                >
                  <div className="bg-muted overflow-hidden rounded-xl border">
                    <AspectRatio ratio={4 / 3}>
                      {block.thumbnailUrl ?? block.coverUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={(block.thumbnailUrl ?? block.coverUrl) as string}
                          alt={block.title}
                          loading="lazy"
                          className="size-full object-contain transition group-hover:scale-[1.02]"
                          style={{ backgroundImage: "var(--srg-bg-checker)" }}
                        />
                      ) : null}
                    </AspectRatio>
                  </div>
                  <p className="mt-2 text-sm font-medium group-hover:underline">
                    {block.title}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {blockRoleLabel(block.role)}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
