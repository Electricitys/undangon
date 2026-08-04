"use client";

import { FC, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useInvalidate, useIsAuthenticated } from "@refinedev/core";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import { Field, FieldLabel } from "@repo/ui/components/ui/field";
import { Spinner } from "@repo/ui/components/ui/spinner";
import { authenticate } from "@/components/providers/session-actions";

/**
 * Shown when the session expires while the app is open. Lets the user sign back
 * in WITHOUT navigating, so unsaved work on the current page (e.g. the editor)
 * is preserved. On success it re-verifies auth and invalidates cached data so
 * the page picks up where it left off. "Go to login page" is the escape hatch.
 */
export const ReloginDialog: FC = () => {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const invalidate = useInvalidate();
  const { refetch } = useIsAuthenticated();
  const pathname = usePathname();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const res = await authenticate(identifier, password);
    if (!res.success) {
      setSubmitting(false);
      setError(res.error?.message ?? "Could not sign in. Please try again.");
      return;
    }

    // Session restored — refresh auth state and re-fetch data in place.
    await refetch?.();
    invalidate({ invalidates: ["all"] });
    setSubmitting(false);
  };

  return (
    <Dialog open>
      <DialogContent
        showCloseButton={false}
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Your session expired</DialogTitle>
          <DialogDescription>
            Sign in again to continue. Anything you were working on this page is
            kept.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="relogin-id">Email or Username</FieldLabel>
            <Input
              id="relogin-id"
              autoFocus
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="relogin-pw">Password</FieldLabel>
            <Input
              id="relogin-pw"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>

          {error && <p className="text-destructive text-sm">{error}</p>}

          <DialogFooter className="gap-2 sm:justify-between">
            <Button asChild variant="ghost">
              <Link href={`/login?to=${encodeURIComponent(pathname)}`}>
                Go to login page
              </Link>
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Spinner /> : "Sign in"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
