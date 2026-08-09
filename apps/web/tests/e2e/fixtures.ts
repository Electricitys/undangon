import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { E2EFixtures } from "./global-setup";

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Reads what `global-setup` seeded.
 *
 * Through a file rather than a module export: Playwright loads global setup and
 * the specs in separate module registries, so a value exported from setup is
 * `undefined` by the time a spec imports it — which fails as a confusing
 * "cannot read property of undefined" rather than as a missing fixture.
 */
export const fixtures = (): E2EFixtures =>
  JSON.parse(
    readFileSync(path.join(here, ".auth", "fixtures.json"), "utf8"),
  ) as E2EFixtures;

export type { E2EFixtures };
