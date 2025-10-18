import { LoginForm } from "@/components/refine-ui/form/login-form";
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
      <LoginForm />
    </div>
  );
}
