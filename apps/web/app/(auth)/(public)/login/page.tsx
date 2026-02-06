import {
  APP_DESCRIPTION,
  APP_NAME,
  PAYLOAD_TOKEN_KEY,
} from "@/components/constants";
import { serverSideClientSDK } from "@/components/providers/server-side-client-sdk";
import { serverDataProvider } from "@/components/providers/server-side-data-provider";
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
  const parsed = decodeJWTUnsafe(token?.value) as CookieToken | null;

  if (parsed) {
    if (Date.now() / 1000 < parsed.exp) {
      const isAuth = serverSideClientSDK().me(
        { collection: "users" },
        {
          credentials: "include",
        },
      );
      if (isAuth) {
        console.log(isAuth);
        return redirect("/dashboard");
      }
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
