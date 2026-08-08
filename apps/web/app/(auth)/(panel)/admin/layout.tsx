import { PropsWithChildren } from "react";
import { requireRole } from "@/components/providers/server-auth";
import { ADMIN_ROLES } from "@/components/constants";

/**
 * Platform-operator surfaces: recording payments and granting plans.
 *
 * Guarded server-side, because everything under here can hand out paid
 * entitlements for free. Payload's access control still has the last word on the
 * data (`orders` and `subscriptions` are admin-only to write), but hiding a nav
 * item is not a guard — `/admin/orders` has to reject a typed URL too.
 */
export default async function AdminLayout({ children }: PropsWithChildren) {
  await requireRole(ADMIN_ROLES, { returnTo: "/admin/orders" });
  return <>{children}</>;
}
