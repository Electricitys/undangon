/**
 * Where a published page fetches the Lottie player from.
 *
 * Same-origin and static: `scripts/vendor-lottie.mjs` copies
 * `lottie-web/build/player/lottie_light.min.js` here from `node_modules` on
 * `prebuild` and `predev`, and asserts that this file names the path it wrote —
 * so the two cannot drift into a URL nothing serves.
 *
 * Deliberately unversioned. A hashed filename would let the file be cached
 * immutably, but it would also have to be threaded through this constant, the
 * vendoring script and the runtime's serialized config on every dependency bump;
 * a plain revalidation of a 46 KB file is the cheaper trade until published pages
 * get a considered caching policy of their own.
 *
 * `packages/editor` never sees this. `collectLottieAssets` takes the URL as an
 * argument precisely so the editor package can stay free of any `lottie-web`
 * dependency — it is reachable from the API's server graph.
 */
export const LOTTIE_PLAYER_SRC = "/vendor/lottie_light.min.js";
