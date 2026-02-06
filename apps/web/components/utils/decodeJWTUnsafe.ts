export function decodeJWTUnsafe(token?: string) {
  if (!token) return null;
  const [, payload] = token.split(".");
  if (!payload) return null;
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
}
