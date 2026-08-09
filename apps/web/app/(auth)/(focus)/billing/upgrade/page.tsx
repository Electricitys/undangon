import type { Metadata } from "next";
import { APP_NAME } from "@/components/constants";
import { UpgradeFlow } from "@/components/pages/panel/billing/upgrade-flow";

export const metadata: Metadata = { title: `Upgrade · ${APP_NAME}` };

/**
 * `/billing/upgrade` — full screen, no sidebar (see the `(focus)` layout).
 *
 * `/billing` itself lives in `(panel)`; only this child route is in `(focus)`,
 * so the two groups never resolve the same URL.
 */
export default function UpgradePage() {
  return <UpgradeFlow />;
}
