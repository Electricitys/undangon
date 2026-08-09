import type { Metadata } from "next";
import { CheckinScanner } from "@/components/pages/checkin/checkin-scanner";

export const dynamic = "force-dynamic";

/**
 * The door.
 *
 * Deliberately **not** under `(auth)`: the people scanning at a wedding are two
 * relatives and a friend working for three hours on their own phones. Requiring
 * an account would mean adding each of them to the team, which consumes a paid
 * seat and hands them write access to the invitation's design. The unguessable
 * code in the URL is the credential, exactly as it is for a team join link — and
 * the host revokes it by replacing it.
 *
 * The title says nothing about which event this is. The page is reached from a
 * link pasted into a group chat, and a link preview naming somebody's wedding to
 * everyone in that chat is a disclosure the host did not ask for.
 */
export const metadata: Metadata = {
  title: "Check-in",
  robots: { index: false, follow: false },
};

export default async function CheckinPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <CheckinScanner code={code} />;
}
