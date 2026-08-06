import { DESIGNER_ROLES } from "@/components/constants";
import { requireRole } from "@/components/providers/server-auth";

/**
 * Designer-only gate for the template editor. Separate from the `(panel)`
 * templates guard because the editor lives in its own route group (full-bleed,
 * no sidebar) — a guard on one does not cover the other.
 */
export default async function TemplateEditorLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await requireRole(DESIGNER_ROLES, { returnTo: "/templates" });

  return children;
}
