"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeftIcon, HomeIcon } from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@repo/ui/components/ui/breadcrumb";
import { Button } from "@repo/ui/components/ui/button";
import { Separator } from "@repo/ui/components/ui/separator";
import { RefreshButton } from "@/components/refine-ui/buttons/refresh";
import { ApplicationSettings } from "@/components/pages/panel/settings/application-settings";
import { NotificationSettings } from "@/components/pages/panel/settings/notification-settings";
import { PanelHeader } from "@/components/refine-ui/layout/panel-header";

/**
 * Per-user settings.
 *
 * This page used to wrap everything in a `<Form>` whose `onSubmit` was
 * `() => {}` — a save button that saved nothing, which is the same class of defect
 * as the dead menu items in `nav-user.tsx` and sat on the very page that now
 * explains why email notifications do not send. It is gone: **each card owns its
 * own persistence.** `ApplicationSettings` writes the theme to localStorage;
 * `NotificationSettings` writes to the `users` record on toggle.
 */
export default function SettingsPage() {
  const router = useRouter();

  return (
    <div className="flex flex-col gap-4 pb-12">
      <PanelHeader>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <Link href="/dashboard">
                <HomeIcon className="size-4" />
              </Link>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>Settings</BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </PanelHeader>

      <div className={"flex gap-1 items-center justify-between -ml-2.5 px-11"}>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={router.back}>
            <ArrowLeftIcon className="h-4 w-4" />
          </Button>
          <h2 className="text-2xl font-bold">Settings</h2>
        </div>

        <div className="flex items-center gap-2">
          <RefreshButton variant="outline" />
        </div>
      </div>

      <div className="px-11 flex flex-col gap-6">
        <Separator />
        <ApplicationSettings />
        <Separator />
        <NotificationSettings />
      </div>
    </div>
  );
}
