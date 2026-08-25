"use client";

/**
 * The anonymous onboarding form's draft — what survives the register round
 * trip.
 *
 * A visitor fills in names and dates on `/start/[slug]` before they have an
 * account, so there is no row to save to; the values wait in `localStorage`
 * until registration lands them back on the same URL and the form resumes.
 * Keyed by template **id** (slugs can change under a draft), one draft per
 * template, versioned so a future shape change can discard rather than
 * misread.
 *
 * Every access is inside try/catch on purpose: storage can be full, blocked or
 * absent (private mode, embedded webviews), and the funnel must degrade to
 * "the values did not survive the trip" — the invitation still gets created
 * from the designer's defaults — never to a broken page.
 */

const PREFIX = "undangon:start-draft:";
const VERSION = 1;

/** Drafts older than this are swept — abandoned funnels, not treasured work. */
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type StartDraft = {
  v: number;
  templateId: number;
  slug: string;
  title: string;
  values: Record<string, unknown>;
  savedAt: string;
};

const keyFor = (templateId: number) => `${PREFIX}${templateId}`;

export const saveStartDraft = (
  draft: Omit<StartDraft, "v" | "savedAt">,
): void => {
  try {
    window.localStorage.setItem(
      keyFor(draft.templateId),
      JSON.stringify({ ...draft, v: VERSION, savedAt: new Date().toISOString() }),
    );
  } catch {
    // Storage unavailable — the form still works, the trip is just lossy.
  }
};

export const readStartDraft = (templateId: number): StartDraft | null => {
  try {
    const raw = window.localStorage.getItem(keyFor(templateId));
    if (!raw) return null;
    const draft = JSON.parse(raw) as StartDraft;
    if (draft?.v !== VERSION || typeof draft.values !== "object") return null;
    if (Date.now() - Date.parse(draft.savedAt) > TTL_MS) return null;
    return draft;
  } catch {
    return null;
  }
};

export const clearStartDraft = (templateId: number): void => {
  try {
    window.localStorage.removeItem(keyFor(templateId));
  } catch {
    // Nothing to do — an unremovable draft is swept by TTL eventually.
  }
};

/** Drop every expired draft. Called once when the form mounts. */
export const sweepStartDrafts = (): void => {
  try {
    const doomed: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      try {
        const draft = JSON.parse(
          window.localStorage.getItem(key) ?? "",
        ) as StartDraft;
        if (
          draft?.v !== VERSION ||
          Date.now() - Date.parse(draft.savedAt) > TTL_MS
        ) {
          doomed.push(key);
        }
      } catch {
        doomed.push(key);
      }
    }
    doomed.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Same posture as above.
  }
};
