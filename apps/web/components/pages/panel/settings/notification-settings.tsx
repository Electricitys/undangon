"use client";

import { useEffect, useState } from "react";
import { useGetIdentity, useOne, useUpdate } from "@refinedev/core";
import { toast } from "sonner";
import { AlertTriangleIcon } from "lucide-react";
import { Badge } from "@repo/ui/components/ui/badge";
import { Separator } from "@repo/ui/components/ui/separator";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { Switch } from "@repo/ui/components/ui/switch";
import { Label } from "@repo/ui/components/ui/label";
import type { User } from "@/components/providers/payload-types";

/**
 * Notification preferences.
 *
 * ## Why the email row says what it says
 *
 * There is **no mail transport in this deployment** — no adapter, no credentials,
 * nothing that could send. The switch is real and the preference is really stored
 * (`users.notifications.emailEnabled`), and `utils/notify.ts` really reads it on
 * every notification before calling a dispatcher that deliberately does nothing.
 * That is what makes adding delivery later a one-function change rather than a
 * migration and a re-consent.
 *
 * But a switch that looks like it turns on email and does not is precisely the
 * thing `CLAUDE.md` forbids — a page promising a control that does not exist. So
 * three things are non-negotiable here, and none of them should be "tidied":
 *
 * - The **"Not sending yet" badge** sits beside the label, always.
 * - The explanation is **permanently visible**, not in a tooltip. Somebody has to
 *   choose to hover a tooltip; nobody has to choose to read a paragraph they can
 *   already see.
 * - The amber warning renders **only while the value is `true`** — the one state
 *   that could actually mislead is the one state that carries a warning.
 *
 * In-app is shown as a static row rather than a switch, because there is nothing
 * to switch: notifications are always written, and offering an off position that
 * did nothing would be the same defect in the opposite direction.
 *
 * Saves the way `/account` does — `useOne` + `useUpdate` on `users`, no custom
 * endpoint, since `canUpdateUser` already lets a person edit their own record.
 */
export function NotificationSettings() {
  const { data: identity } = useGetIdentity<User>();
  const { result: user, query } = useOne<User>({
    resource: "users",
    id: identity?.id,
    queryOptions: { enabled: identity?.id != null },
    meta: { depth: 0 },
  });

  const { mutateAsync: update } = useUpdate<User>();

  const [emailEnabled, setEmailEnabled] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) setEmailEnabled(Boolean(user.notifications?.emailEnabled));
  }, [user]);

  const save = async (next: boolean) => {
    if (!identity?.id) return;

    // Optimistic, then reconciled from the server below. A toggle that waits for a
    // round trip before moving feels broken.
    setEmailEnabled(next);
    setSaving(true);
    try {
      await update({
        resource: "users",
        id: identity.id,
        values: { notifications: { emailEnabled: next } },
        successNotification: false,
        errorNotification: false,
      });
      toast.success(
        next
          ? "Preference saved. Nothing is emailed yet."
          : "Preference saved."
      );
      await query.refetch();
    } catch (error) {
      setEmailEnabled(!next);
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not save your preference."
      );
    } finally {
      setSaving(false);
    }
  };

  const loading = query.isLoading;

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-xl font-medium">Notifications</h3>

      <div className="flex max-w-2xl flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-medium">In-app</p>
            <p className="text-sm text-muted-foreground">
              New activity appears in the bell in the top bar. This cannot be
              turned off.
            </p>
          </div>
          <Badge variant="secondary" className="mt-0.5 shrink-0">
            On
          </Badge>
        </div>

        <Separator />

        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Label
                htmlFor="email-notifications"
                className="text-sm font-medium"
              >
                Email activity notifications
              </Label>
              <Badge variant="secondary" className="shrink-0">
                Not sending yet
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Nothing is emailed: this deployment has no mail service connected,
              so turning this on only records your preference for when email
              notifications ship. Everything still appears in the bell.
            </p>
            {emailEnabled && !loading && (
              <p className="flex items-start gap-1.5 pt-1 text-sm text-amber-600 dark:text-amber-500">
                <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  You have this on, but no email is being sent yet.
                </span>
              </p>
            )}
          </div>

          {loading ? (
            <Skeleton className="mt-0.5 h-5 w-9 shrink-0 rounded-full" />
          ) : (
            <Switch
              id="email-notifications"
              className="mt-0.5 shrink-0"
              checked={emailEnabled}
              disabled={saving}
              onCheckedChange={(next) => void save(next)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
