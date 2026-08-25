import { Command } from "commander";

import app from "./app";
import CONSTANTS from "./constants";

const program = new Command();
program
  .name("font-source")
  .description("Font preview generator")
  .version(CONSTANTS.VERSION)

  .option("-p --port <number>", "server port. DEFAULT: $PORT, else 3003")
  .parse(process.argv);

const options = program.opts();

/**
 * `PORT` first, then `--port`, then 3003.
 *
 * The env var comes first because that is how this runs in a container: the
 * image sets `PORT` and `CMD` carries no flag. It used to be `--port` only, with
 * a 3000 default, while `pnpm dev` passed `-p 3003` and the rest of the repo —
 * the web app's proxy, the compose files, the docs — all assumed 3003. So
 * `pnpm start` and every Docker run silently listened on the wrong port.
 */
const port = process.env.PORT || options.port || 3003;

const server = app.listen(port, () => {
  return console.log(`[APP] Express is listening at http://localhost:${port}`);
});

const shutdown = () => {
  console.log("[APP] Closing server...");
  console.log("[APP] ======================");

  server.close(() => {
    console.log("[APP] Server closed.");
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
