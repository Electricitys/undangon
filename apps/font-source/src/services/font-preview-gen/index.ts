import { Application } from "express";
import { EnvType } from "../../env";
import { fontGenWrapper } from "@repo/font-preview-gen";

export default async function fontGenConfigure(app: Application) {
  const env = app.get("config") as EnvType;
}
