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

/**
 * The designer's signed-in state, for the two editors gated on `DESIGNER_ROLES`.
 *
 * A spec opts in with `test.use({ storageState: DESIGNER_STATE })`. The suite's
 * default state is the `paid` fixture, who is a customer — see the note beside
 * `DESIGNER_STATE_FILE` in `global-setup.ts`.
 */
export const DESIGNER_STATE = path.join(here, ".auth", "designer.json");

/**
 * A stable synthetic address per label, in the `203.0.113.0/24` documentation range
 * (RFC 5737) so it can never be mistaken for a real client.
 *
 * Derived from the label rather than from a counter: Playwright loads each spec file
 * in its own module registry, so a module-level counter restarts at 1 in every file
 * and two specs would quietly share a bucket again. Two octets give 65k values,
 * which is ample for the number of distinct labels a suite has.
 */
const addressFor = (label: string): string => {
  let hash = 0;
  for (const char of label) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `203.0.113.${(hash % 254) + 1}`;
};

/**
 * Browser-context options that make a signed-out visitor look like **its own
 * client** to the API's rate limiter.
 *
 * The public write endpoint allows five posts per ten minutes per client, and
 * `clientKey` derives that client from `x-forwarded-for`. Every Playwright context
 * otherwise arrives from the same loopback address, so the whole suite shares one
 * five-post budget — and the specs that post were already close to it. Adding two
 * more tests tipped it over, and the failure reads as a broken feature ("Terlalu
 * banyak percobaan") rather than as a test-isolation problem.
 *
 * This is not weakening the control being tested. These *are* separate visitors;
 * only the test collapses them onto one IP. The limiter is deliberately keyed on a
 * client-controlled header — `rate-limit.ts` says so in as many words, because the
 * code and not the address is the security boundary — so setting it here exercises
 * exactly the path a real deployment behind a proxy takes.
 *
 * A spec that wants to assert the limiter *fires* must therefore reuse one label
 * across its requests, so they land in one bucket.
 *
 * Give each posting test its own label. Reusing one across two tests reintroduces
 * the shared budget, just with more steps.
 */
export const asFreshClient = (label: string) => ({
  storageState: { cookies: [], origins: [] },
  extraHTTPHeaders: {
    "x-forwarded-for": addressFor(label),
    // Purely diagnostic: it shows up in API logs next to the requests it made.
    "x-e2e-client": label,
  },
});

export type { E2EFixtures };
