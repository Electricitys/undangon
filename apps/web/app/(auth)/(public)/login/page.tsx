import {
  APP_DESCRIPTION,
  APP_NAME,
  PAYLOAD_TOKEN_KEY,
} from "@/components/constants";
import { LoginForm } from "@/components/refine-ui/form/login-form";
import { CookieToken } from "@/components/types";
import { decodeJWTUnsafe } from "@/components/utils/decodeJWTUnsafe";
import { cn } from "@repo/ui/lib/utils";
import { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: APP_NAME || "Login - Undangon",
  description: APP_DESCRIPTION || "Digital Invitation",
};

export default async function LoginPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PAYLOAD_TOKEN_KEY);

  if (token?.value) {
    const parsed = decodeJWTUnsafe(token.value) as CookieToken | null;
    // If we have a valid, unexpired token, redirect to the dashboard
    if (parsed && Date.now() / 1000 < parsed.exp) {
      return redirect("/dashboard");
    }
  }

  return (
    <div
      className={cn(
        "flex",
        "items-center",
        "justify-center",
        "h-screen",
        "w-screen",
      )}
    >
      <LoginForm />
    </div>
  );
}
