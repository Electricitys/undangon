import { PropsWithChildren } from "react";
import { requireRole } from "@/components/providers/server-auth";
import { DESIGNER_ROLES } from "@/components/constants";

/**
 * Designer-only surfaces beyond template authoring itself.
 *
 * Guarded with the same role group as `/templates`, and for the same reason a guard
 * exists there at all: hiding a nav item is not a guard, and `/studio/earnings`
 * names what a space has sold.
 */
export default async function StudioLayout({ children }: PropsWithChildren) {
  await requireRole(DESIGNER_ROLES, { returnTo: "/studio/earnings" });
  return <>{children}</>;
}
