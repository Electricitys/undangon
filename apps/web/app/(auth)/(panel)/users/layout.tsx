import { ADMIN_ROLES } from "@/components/constants";
import { requireRole } from "@/components/providers/server-auth";

/** Admin-only gate for user administration. */
export default async function UsersLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await requireRole(ADMIN_ROLES, { returnTo: "/users" });

  return children;
}
