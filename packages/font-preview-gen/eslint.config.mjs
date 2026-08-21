import { config } from "@repo/eslint-config/base";

/**
 * This package had no `lint` or `check-types` script at all, so it sat outside
 * both gates — which is the same reason its two failing tests went unnoticed.
 * `src` only: `dist/` is build output.
 */
export default [...config, { ignores: ["dist/**"] }];
