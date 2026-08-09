import type { Metadata } from "next";
import { APP_NAME } from "@/components/constants";
import { JoinTeamFlow } from "@/components/pages/panel/teams/join-team-flow";

export const metadata: Metadata = { title: `Join a team · ${APP_NAME}` };

type Params = Promise<{ code: string }>;

/**
 * `/join/[code]` — what a shared join link opens.
 *
 * Lives in `(focus)` rather than `(public)` on purpose: the layout there already
 * requires a session and redirects to `/login?to=…`, which is exactly the
 * behaviour this needs. Someone with no account registers, comes back to this
 * same URL, and asks to join — with no bespoke redirect handling here.
 *
 * No sidebar either, which is right for a page whose whole job is one decision.
 */
export default async function JoinPage({ params }: { params: Params }) {
  const { code } = await params;
  return <JoinTeamFlow code={code} />;
}
