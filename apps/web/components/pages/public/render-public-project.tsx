import { ReactElement } from "react";
import { notFound } from "next/navigation";
import { ProjectData } from "grapesjs";
import { DataProvider } from "@refinedev/core";
import { renderProjectData, RenderEnv } from "@repo/editor/render";
import { optionalAuthedServerClient } from "@/components/providers/server-auth";
import {
  fetchPublicDoc,
  fetchPublicGuest,
  PublicResource,
} from "@/components/pages/public/public-doc";
import {
  invitationUrl,
  requestOrigin,
} from "@/components/pages/public/request-origin";
import { collectAnimationAssets } from "@repo/editor/animation";
import { collectDialogNoScript, collectLoaderAssets } from "@repo/editor/loader";
import { collectLottieAssets } from "@repo/editor/lottie";
import { collectLayoutAssets } from "@repo/editor/layout";
import { LOTTIE_PLAYER_SRC } from "@/components/pages/public/lottie-player";
import { UNDANGON_RUNTIME_PLUGINS } from "@/components/pages/editor/runtime-plugins";
import { compileTailwindFor } from "@/components/pages/public/tailwind-runtime";
import { Watermark } from "@/components/pages/public/watermark";
import type { GuestValues } from "@repo/editor/guest-fields";

/**
 * Renders a published invitation/template headlessly and returns the styled
 * markup. Runs the runtime plugins (fonts, cover block) that opt into `env` via
 * `renderProjectData`, so preview/production stay consistent with the editor
 * and always emit CSS. `data-env` drives the cover block's runtime script.
 *
 * The two environments authenticate differently, on purpose:
 * - **production** — anonymous, via the API's credential-free public endpoint,
 *   which only serves published documents.
 * - **preview** — as the signed-in user, because a preview may show unpublished
 *   work. Previously this used a shared service key, which let anyone view
 *   anyone else's drafts by guessing a slug.
 *
 * `guestCode` is the `?to=` on a personalised link. It is resolved here rather
 * than by the caller so that every route which renders an invitation gets the
 * same treatment, and so an unknown or forwarded code degrades to the generic
 * page in exactly one place. `data-guest-code` is stamped on the wrapper because
 * the RSVP block's runtime script reads it — the block is serialized HTML with no
 * props, so an attribute is the only channel.
 */
export async function renderPublicProject({
  resource,
  slug,
  env,
  guestCode,
}: {
  resource: PublicResource;
  slug: string;
  env: RenderEnv;
  guestCode?: string | null;
}): Promise<ReactElement> {
  const loaded = await loadProjectData(resource, slug, env);
  if (!loaded) notFound();

  const guest =
    resource === "invitations" ? await loadGuest(slug, guestCode) : null;

  const { html, css } = renderProjectData(loaded.projectData, {
    plugins: UNDANGON_RUNTIME_PLUGINS,
    env,
    contentValues: loaded.contentValues,
    guest,
  });

  /**
   * The utility classes the design uses, compiled here because nothing scans the
   * database — see `tailwind-runtime.ts` for the whole story.
   *
   * Emitted **before** `css`, and that order is load-bearing: the utilities land
   * in `@layer utilities` while the project's own rules are unlayered, so an
   * explicit Style Manager edit always beats a utility class. Getting this
   * backwards would make a designer's edit silently lose to a class they cannot
   * see.
   */
  const utilities = await compileTailwindFor(html);

  /**
   * Motion, derived from the same markup and for the same reason: which presets
   * a design uses is only knowable from what the render produced.
   *
   * `null` when the design animates nothing, which is the common case — such a
   * page ships byte-identical to how it shipped before animation existed.
   *
   * Two things about the placement below are load-bearing:
   *
   * - The **script is prepended**, ahead of the markup it governs. It stamps each
   *   element as the parser produces it, so nothing is ever seen and then hidden.
   *   Emitting it at the end (which is where GrapesJS puts component scripts)
   *   would guarantee that flash on exactly the slow mobile connection this
   *   product is opened on.
   * - The **animation CSS goes last**, after the project's own rules, because it
   *   only ever sets custom properties and `animation-*`. A designer's Style
   *   Manager edit still wins everything it used to win.
   */
  const animation = collectAnimationAssets(html);

  /**
   * The loading screen, derived the same way and `null` for the vast majority of
   * pages that have none.
   *
   * Its script is prepended for the same no-flash reason as animation's, and it
   * disarms the stylesheet's no-JS failsafe as its first act — so on a page with
   * a working script the CSS timer never competes.
   *
   * The **CSS goes last, after animation's**, which matters in one specific way:
   * both sheets write `animation`, and the overlay's own failsafe must not be
   * reachable by an entrance preset a designer happened to put on the splash.
   * Ordering it last means the loader's `animation: none` on the armed and done
   * states wins, so a decorated overlay still dismisses.
   */
  const loader = collectLoaderAssets(html);

  /**
   * Lottie, derived the same way and `null` for every page without one — which
   * matters more here than for the other two, because the runtime is also the
   * only thing that ever requests the 46 KB player. A page with no animation
   * carries no script, no stylesheet and no player fetch.
   *
   * Its script goes **after** the loader's: the loader disarms its own CSS
   * failsafe as its first act, and nothing should be scheduled ahead of that.
   *
   * Its CSS goes **last**, after animation's and the loader's, for one specific
   * reason: the rule that fades a Lottie's poster out is gated on a state only
   * this runtime writes, and it must not be reachable by an entrance preset a
   * designer happened to put on the same block.
   */
  const lottie = collectLottieAssets(html, { playerSrc: LOTTIE_PLAYER_SRC });

  /**
   * The cover's no-JS escape hatch, and `null` for every page without a cover.
   *
   * Unlike the three above this is a `<noscript>`, not a script or a sheet, so it
   * carries no ordering constraint against them — it is only ever read on a page
   * where none of them ran.
   */
  const dialogNoScript = collectDialogNoScript(html);

  /**
   * The mobile frame, and `null` for every responsive design — which is every
   * design that existed before the mode did, so those pages ship byte-identical
   * output.
   *
   * The **backdrop element goes first**, before the markup it sits behind. It is
   * `position: fixed` with `z-index: 0` against a column at `z-index: 1`, so
   * paint order does not depend on it — but a decorative element that arrives
   * after the content is one a screen reader has to walk past on the way out,
   * and `aria-hidden` is cheaper to trust when the thing is out of the way.
   *
   * The **CSS goes after `css`** and before animation's, and both halves of that
   * matter. After the project's own rules, because the column's `width` and
   * `overflow` have to beat whatever the wrapper was styled with — a designer
   * who set a width on the wrapper did so for the unframed page. Before
   * animation, the loader and Lottie, because those three write `animation` and
   * custom properties and their ordering against each other is argued above;
   * nothing here touches either, so inserting it ahead of them leaves that whole
   * argument intact.
   */
  const layout = collectLayoutAssets(html);

  return (
    <>
      <div
        data-env={env}
        data-guest-code={guest?.code || undefined}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{
          __html:
            `${animation?.script ?? ""}` +
            `${loader?.script ?? ""}` +
            `${lottie?.script ?? ""}` +
            `<style>${utilities}${css}${layout?.css ?? ""}${animation?.css ?? ""}${loader?.css ?? ""}${lottie?.css ?? ""}</style>` +
            `${dialogNoScript ?? ""}` +
            `${layout?.backdrop ?? ""}` +
            html,
        }}
      />
      {loaded.watermark && <Watermark />}
    </>
  );
}

/**
 * Resolves the addressed guest, and builds the personalised link a designer can
 * bind to (`guest.values.link`).
 *
 * Returns null — never throws, never 404s — for an unknown or foreign code. The
 * commonest reason a code does not resolve is that a guest forwarded their
 * message to somebody else, and that person should still see the invitation.
 *
 * The link is composed here rather than by the API because the API has no notion
 * of the web origin: it is reached through the Next proxy and never learns what
 * host the browser typed.
 */
const loadGuest = async (
  slug: string,
  guestCode?: string | null,
): Promise<(GuestValues & { code: string }) | null> => {
  if (!guestCode) return null;

  const guest = await fetchPublicGuest(slug, guestCode);
  if (!guest) return null;

  return {
    code: guest.code,
    name: guest.name,
    salutation: guest.salutation ?? null,
    seats: guest.seats ?? null,
    rsvpStatus: guest.rsvp?.status ?? null,
    link: invitationUrl(await requestOrigin(), slug, guest.code),
  };
};

type LoadedProject = {
  projectData: ProjectData;
  /** Customer answers, merged into the reserved `content` data source at render. */
  contentValues: Record<string, unknown> | null;
  /** Whether the free-plan badge belongs on this page. Templates never carry it. */
  watermark: boolean;
};

const asContentValues = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/**
 * Both branches must return `contentValues` **and `watermark`** alongside the
 * project, or preview and production diverge: preview reads the whole document
 * as the owner and would show the customer's answers, while production would
 * fall back to the designer's placeholders. The public endpoint whitelists
 * `contentValues` and derives `watermark` explicitly for this reason.
 *
 * The badge is the same trap in a new place. Production gets it computed by the
 * API; preview has to ask for it separately, because the plain document read
 * returns `team` but knows nothing about that team's plan. Skipping it here
 * would mean a customer proofreads a clean page and publishes a badged one.
 */
const loadProjectData = async (
  resource: PublicResource,
  slug: string,
  env: RenderEnv,
): Promise<LoadedProject | null> => {
  // A template is a designer's artefact, not a published product — no badge.
  const badgeable = resource === "invitations";

  if (env === "production") {
    const doc = await fetchPublicDoc(resource, slug);
    if (!doc?.data) return null;
    return {
      projectData: doc.data as ProjectData,
      contentValues: asContentValues(doc.contentValues),
      // Fail closed: an older API that does not send the flag shows the badge.
      watermark: badgeable && doc.watermark !== false,
    };
  }

  // Preview: only the owning team may see unpublished work.
  const client = await optionalAuthedServerClient();
  if (!client) return null;

  const res = await client
    .getOne<{ id: number; data: unknown; contentValues?: unknown; team?: unknown }>({
      resource,
      id: 0,
      meta: { slug },
    })
    .catch(() => null);

  if (!res?.data?.data) return null;
  return {
    projectData: res.data.data as ProjectData,
    contentValues: asContentValues(res.data.contentValues),
    watermark: badgeable && (await previewWatermark(client, res.data.team)),
  };
};

const teamId = (value: unknown): number | null => {
  if (value == null) return null;
  if (typeof value === "object") return (value as { id?: number }).id ?? null;
  const id = Number(value);
  return Number.isFinite(id) ? id : null;
};

/**
 * Resolves the badge for a preview, as the signed-in user.
 *
 * Fails **closed** — a failed lookup shows the badge. Getting this backwards
 * would mean an outage silently upgrades every free page.
 */
const previewWatermark = async (
  client: DataProvider,
  team: unknown,
): Promise<boolean> => {
  const id = teamId(team);
  if (!id || !client.custom) return true;

  const res = await client
    .custom<{ entitlements?: { removeWatermark?: boolean } }>({
      url: `/teams/${id}/entitlements`,
      method: "get",
    })
    .catch(() => null);

  return !res?.data?.entitlements?.removeWatermark;
};
