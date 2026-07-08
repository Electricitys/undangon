import { Command } from "commander";

import app from "./app";
import CONSTANTS from "./constants";

const program = new Command();
program
  .name("font-source")
  .description("Font preview generator")
  .version(CONSTANTS.VERSION)

  .option("-p --port <number>", "server port. DEFAULT: 3000")
  .parse(process.argv);

const options = program.opts();

const port = options.port || 3000;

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
