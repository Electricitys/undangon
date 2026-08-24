/**
 * Node-only. **Must not be reachable from `index.mjs`** — see the header on
 * `formatReport` in `./report.mjs`. `process.stderr` is a build error in the Edge
 * bundle that traces `@repo/env` through `apps/web/instrumentation.ts`, so this
 * one line is deliberately quarantined behind its own entry point (`@repo/env/tty`)
 * that only the raw `node` CLIs import.
 *
 * Colour only when stderr is a terminal, and never when NO_COLOR is set; CI logs
 * and `docker build` output stay clean.
 */
export const stderrColor = () => process.stderr?.isTTY === true && !process.env.NO_COLOR
