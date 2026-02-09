import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { decodeJWTUnsafe } from "@/components/utils/decodeJWTUnsafe";
import { CookieToken } from "@/components/types";
import { PAYLOAD_TOKEN_KEY } from "@/components/constants";

export default async function Home() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PAYLOAD_TOKEN_KEY);
  const parsed = decodeJWTUnsafe(token?.value) as CookieToken | null;

  if (!parsed || Date.now() / 1000 < parsed.exp) {
    return redirect("/dashboard");
  }

  redirect("/welcome");
}
