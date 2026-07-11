import { Application } from "express";
import { EnvType } from "../../env";

export default async function fontGenConfigure(app: Application) {
  const env = app.get("config") as EnvType;
}
