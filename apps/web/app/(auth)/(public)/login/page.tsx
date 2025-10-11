import { SignInForm } from "@/components/refine-ui/form/sign-in-form";
import { cn } from "@repo/ui/lib/utils";

export default function LoginPage() {
  return (
    <div
      className={cn(
        "flex",
        "items-center",
        "justify-center",
        "h-screen",
        "w-screen"
      )}
    >
      <SignInForm />
    </div>
  );
}
