import type { BlockFragment } from "@repo/editor/blocks";

/** One row of `GET /blocks/library`. Deliberately never carries `content`. */
export type BlockLibraryRow = {
  id: number;
  kind: "block";
  title: string;
  slug: string | null;
  description: string | null;
  role: string | null;
  thumbnailUrl: string | null;
  coverUrl: string | null;
  model: string;
  priceCents: number;
  currency: string;
  designer: { displayName: string } | null;
  visibility: string;
  mine: boolean;
  access:
    | { allowed: true; via: "free" | "plan" | "purchase" }
    | { allowed: false; reason: "needs_plan" | "needs_purchase" };
};

export type BlockLibraryResponse = {
  docs: BlockLibraryRow[];
  totalDocs: number;
  totalPages: number;
  page: number;
  hasNextPage: boolean;
  teamId: number;
};

/** The 200 body of `POST /blocks/use/:id`. */
export type BlockUseResponse = {
  id: number;
  title: string;
  role: string;
  via: "free" | "plan" | "purchase";
  content: BlockFragment;
};

/** What the editor is currently editing, so a usage row can name its host. */
export type BlockHost = {
  type: "invitation" | "template";
  id: number | string;
};

export const isLocked = (row: BlockLibraryRow): boolean => !row.access.allowed;
