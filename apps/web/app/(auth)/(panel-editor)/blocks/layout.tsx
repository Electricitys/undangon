import { DESIGNER_ROLES } from "@/components/constants";
import { requireRole } from "@/components/providers/server-auth";

/**
 * Designer-only gate for the dedicated block editor.
 *
 * Note the asymmetry with the rest of blocks: **anyone** may save a block from
 * the canvas and reuse it, which is why `/blocks` in the panel is ungated. The
 * standalone editor is an authoring tool for people who make blocks to sell, so
 * it carries the same guard the template editor does.
 *
 * Separate from any `(panel)` guard because the editor lives in its own route
 * group (full-bleed, no sidebar) — a guard on one does not cover the other.
 */
export default async function BlockEditorLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await requireRole(DESIGNER_ROLES, { returnTo: "/blocks" });

  return children;
}
