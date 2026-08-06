import { DESIGNER_ROLES } from "@/components/constants";
import { requireRole } from "@/components/providers/server-auth";

/**
 * Designer-only gate for template authoring. The sidebar hides these routes from
 * customers, but hiding a link is not a guard — this stops a customer reaching
 * the authoring UI by typing the URL.
 *
 * The customer-facing catalog is `/catalog`, deliberately a sibling route rather
 * than `/templates/browse` — anything nested here inherits this guard.
 */
export default async function TemplatesLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await requireRole(DESIGNER_ROLES, { returnTo: "/templates" });

  return children;
}
