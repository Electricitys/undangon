import { createRequire } from 'node:module'
import { copyFile, mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Copies the Lottie player out of `node_modules` and into `public/`, so a
 * published invitation fetches it from its own origin.
 *
 * ## Why the player is vendored rather than bundled or CDN-loaded
 *
 * A published page has **no React bundle**. It is one `dangerouslySetInnerHTML`
 * of server-rendered markup plus a few inline `<script>` runtimes, so there is no
 * chunk for an npm import to land in — the player has to be a plain URL. And it
 * has to be *our* URL: ADR 0018 already names the third-party font CDN as a cost
 * this product pays, and a wedding invitation should not acquire a second
 * external dependency on its critical path.
 *
 * ## Why `lottie_light`
 *
 * It carries no expression evaluator. A Lottie document can hold After Effects
 * expressions as strings and the full build runs them; `parseLottieUpload` strips
 * them at upload, but a player that *cannot* execute them is a control that does
 * not depend on the parser being perfect. The full build belongs only in the
 * separate animation-editor surface, where it is an npm import into a panel
 * bundle and never reaches a guest.
 *
 * ## If this never runs
 *
 * The player 404s, the runtime's `onerror` fires, and every Lottie on the page
 * stays on its poster. Degraded, never broken — but it does mean this must be
 * wired to `prebuild` and `predev`, because nothing else surfaces it.
 */

const require = createRequire(import.meta.url)
const here = path.dirname(fileURLToPath(import.meta.url))

/**
 * Must match `LOTTIE_PLAYER_SRC` in
 * `components/pages/public/lottie-player.ts`, which is what the runtime is
 * handed. The assertion at the bottom is what keeps the two honest.
 */
const PUBLIC_PATH = '/vendor/lottie_light.min.js'

const SOURCE = require.resolve('lottie-web/build/player/lottie_light.min.js')
const OUT = path.join(here, '..', 'public', PUBLIC_PATH)
const CONSTANT_FILE = path.join(here, '..', 'components', 'pages', 'public', 'lottie-player.ts')

await mkdir(path.dirname(OUT), { recursive: true })
await copyFile(SOURCE, OUT)

const constants = await readFile(CONSTANT_FILE, 'utf8')
if (!constants.includes(`"${PUBLIC_PATH}"`)) {
  throw new Error(
    `vendor-lottie: wrote ${PUBLIC_PATH}, but ${path.relative(process.cwd(), CONSTANT_FILE)} ` +
      `does not reference that path. The runtime would be handed a URL nothing serves.`,
  )
}

const { version } = require('lottie-web/package.json')
console.log(`vendor-lottie: lottie-web ${version} -> public${PUBLIC_PATH}`)
