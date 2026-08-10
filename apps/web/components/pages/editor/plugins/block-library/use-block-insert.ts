"use client";

import { useCallback, useRef, useState } from "react";
import { useEditor } from "@grapesjs/react";
import type { Editor } from "grapesjs";
import { useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import type { BlockFragment } from "@repo/editor/blocks";
import { insertBlockFragment, prepareFragment } from "@repo/editor/blocks";
import { useSpace } from "@/components/providers/space-provider";
import { useBlockHost } from "./context";
import type { BlockLibraryRow, BlockUseResponse } from "./types";

/** Fired at the editor when an insert is refused for want of money. */
export const BLOCK_LOCKED_EVENT = "block:locked";

export type BlockLockedPayload = {
  row: BlockLibraryRow;
  reason: "needs_plan" | "needs_purchase";
  priceCents: number;
  currency: string;
};

type LockedDetail = {
  code?: string;
  priceCents?: number;
  currency?: string;
};

const lockedFrom = (err: unknown): LockedDetail | null => {
  const candidate = (err as { errors?: unknown[] } | null)?.errors?.[0] as
    | LockedDetail
    | undefined;
  if (candidate?.code === "needs_plan" || candidate?.code === "needs_purchase") {
    return candidate;
  }
  return null;
};

/**
 * Fetching a block's fragment and putting it on the canvas.
 *
 * **The fragment is never in the library feed** — `GET /blocks/library` returns
 * covers and prices, never designs — so every insert costs one authorized call
 * to `POST /blocks/use/:id`. That call is the enforcement point *and* the royalty
 * ledger write, which is why it is not cached across sessions: a fetch is a use.
 *
 * Within one editor session it *is* cached, because dragging the same block
 * three times onto one page is one decision by the customer, not three, and
 * three royalty rows would overstate it.
 */
export const useBlockInsert = () => {
  const editor = useEditor() as Editor | undefined;
  const { activeTeamId } = useSpace();
  const host = useBlockHost();

  const cache = useRef(new Map<number, BlockFragment>());
  const inflight = useRef(new Map<number, Promise<BlockFragment | null>>());
  const [pendingId, setPendingId] = useState<number | null>(null);

  const { mutateAsync: use } = useCustomMutation<BlockUseResponse>();

  const fetchFragment = useCallback(
    async (row: BlockLibraryRow): Promise<BlockFragment | null> => {
      const cached = cache.current.get(row.id);
      if (cached) return cached;

      const existing = inflight.current.get(row.id);
      if (existing) return existing;

      const request = (async () => {
        try {
          const res = await use({
            method: "post",
            url: `/blocks/use/${row.id}`,
            values: {
              ...(host ? { hostType: host.type, hostId: host.id } : {}),
              ...(activeTeamId ? { teamId: activeTeamId } : {}),
            },
            successNotification: false,
            errorNotification: false,
          });
          const fragment = res.data.content;
          cache.current.set(row.id, fragment);
          return fragment;
        } catch (err) {
          const lock = lockedFrom(err);
          if (lock) {
            // Entitlement may have changed in another tab since the feed loaded,
            // so this is a real path and not only a belt-and-braces re-check.
            editor?.trigger(BLOCK_LOCKED_EVENT, {
              row,
              reason: lock.code as "needs_plan" | "needs_purchase",
              priceCents: lock.priceCents ?? row.priceCents,
              currency: lock.currency ?? row.currency,
            } satisfies BlockLockedPayload);
            return null;
          }
          toast.error(
            err instanceof Error ? err.message : "Could not load that block.",
          );
          return null;
        } finally {
          inflight.current.delete(row.id);
        }
      })();

      inflight.current.set(row.id, request);
      return request;
    },
    [activeTeamId, editor, host, use],
  );

  /**
   * Warm the cache before a drag can start.
   *
   * `pointerdown` always precedes `dragstart`, so this buys the round trip a
   * head start — but not a guarantee, which is why the tile also supports
   * click-to-insert and why `dragStart` refuses rather than stalls.
   */
  const prefetch = useCallback(
    (row: BlockLibraryRow) => {
      if (!row.access.allowed || cache.current.has(row.id)) return;
      setPendingId(row.id);
      void fetchFragment(row).finally(() => setPendingId(null));
    },
    [fetchFragment],
  );

  const cachedFragment = useCallback((row: BlockLibraryRow): BlockFragment | null => {
    const fragment = cache.current.get(row.id) ?? null;
    // Styles must be in the project *before* GrapesJS performs the drop, or the
    // block paints unstyled for a frame and then jumps.
    if (fragment && editor) prepareFragment(editor, fragment);
    return fragment;
  }, [editor]);

  /** Click-to-insert: always available, and the fallback when a drag is too quick. */
  const insert = useCallback(
    async (row: BlockLibraryRow) => {
      if (!editor) return;
      if (!row.access.allowed) {
        editor.trigger(BLOCK_LOCKED_EVENT, {
          row,
          reason: row.access.reason,
          priceCents: row.priceCents,
          currency: row.currency,
        } satisfies BlockLockedPayload);
        return;
      }

      setPendingId(row.id);
      try {
        const fragment = await fetchFragment(row);
        if (!fragment) return;
        const added = insertBlockFragment(editor, fragment);
        const first = added[0];
        if (first) editor.select(first);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not insert that block.",
        );
      } finally {
        setPendingId(null);
      }
    },
    [editor, fetchFragment],
  );

  return { prefetch, cachedFragment, insert, pendingId, dropCache: () => cache.current.clear() };
};
