// import { captureException } from "@sentry/node";
import { verifyEnv } from "./env";

export default function errorConfigure(
  err: Error,
  req: any,
  res: any,
  next: any,
) {
  // captureException(err);
  console.error(err);
  res.status(500).json({
    error: "Internal Server Error",
    message: err.message,
  });
}

export function errorHandler(err: any) {
  // captureException(err);

  // console.error(err);
}
