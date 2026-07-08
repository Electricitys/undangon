import dotenv from "dotenv";
import type { Application, NextFunction, Request, Response } from "express";

dotenv.config({ path: [".env", ".env.local"], override: true, quiet: true });

import z from "zod";

export const ENV_SCHEMA = z.object({});

export const verifyEnv = () => {
  const env = ENV_SCHEMA.parse(process.env);
  return env;
};

export type EnvType = z.infer<typeof ENV_SCHEMA>;

export default function envConfigure(app: Application) {
  const env = verifyEnv();

  console.log("[APP] CONFIG: ENV", env);

  app.set("config", {
    ...env,
  });

  return function (req: Request, res: Response, next: NextFunction) {
    next();
  };
}
