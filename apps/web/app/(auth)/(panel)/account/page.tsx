"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useGetIdentity, useOne, useUpdate } from "@refinedev/core";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import dayjs from "dayjs";
import { toast } from "sonner";
import { HomeIcon } from "lucide-react";
import { Badge } from "@repo/ui/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@repo/ui/components/ui/breadcrumb";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@repo/ui/components/ui/form";
import { Input } from "@repo/ui/components/ui/input";
import { Separator } from "@repo/ui/components/ui/separator";
import { SidebarTrigger } from "@repo/ui/components/ui/sidebar";
import type { User } from "@/components/providers/payload-types";
import { roleBadgeVariant, roleLabel } from "@/components/constants";
import { useUser } from "@/components/pages/panel/auth-route";
import { UserAvatar } from "@/components/pages/panel/user-avatar";

const profileSchema = z.object({
  name: z.string().max(120).optional(),
  username: z.string().min(3, "At least 3 characters."),
  email: z.string().email("That does not look like an email address."),
});

/**
 * The confirm field is checked here, which it previously was not.
 *
 * The old form declared `confirm_password` in its schema and rendered an input
 * named `password_confirm`, so the field was never registered: it accepted
 * anything, matched nothing, and `password` was `.optional()` — submitting the
 * form empty sent `{ password: undefined }` and reported success. Two different
 * ways to think you had changed your password without changing it.
 */
const passwordSchema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters."),
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "These do not match.",
    path: ["confirmPassword"],
  });

type ProfileForm = z.infer<typeof profileSchema>;
type PasswordForm = z.infer<typeof passwordSchema>;

export default function AccountPage() {
  useDocumentTitle("Account");

  const { user: identity } = useUser();
  const { refetch: refetchIdentity } = useGetIdentity<User>();
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const { result: user, query } = useOne<User>({
    resource: "users",
    id: identity?.id,
    queryOptions: { enabled: identity?.id != null },
    meta: { depth: 1 },
  });
  const { mutateAsync: update } = useUpdate<User>();

  const profileForm = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: "", username: "", email: "" },
  });

  const passwordForm = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  useEffect(() => {
    if (!user) return;
    profileForm.reset({
      name: user.name ?? "",
      username: user.username ?? "",
      email: user.email ?? "",
    });
  }, [user, profileForm]);

  const saveProfile = async (values: ProfileForm) => {
    if (!identity?.id) return;
    setSavingProfile(true);
    try {
      await update({
        resource: "users",
        id: identity.id,
        values,
        successNotification: false,
        errorNotification: false,
      });
      toast.success("Profile saved.");
      // Refetch the identity too, not just this page's copy: the sidebar reads
      // the same query, and leaving it showing the old name is the kind of stale
      // that reads as "it did not save".
      await Promise.all([query.refetch(), refetchIdentity()]);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save your profile.",
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (values: PasswordForm) => {
    if (!identity?.id) return;
    setSavingPassword(true);
    try {
      await update({
        resource: "users",
        id: identity.id,
        values: { password: values.password },
        successNotification: false,
        errorNotification: false,
      });
      toast.success("Password changed.");
      passwordForm.reset({ password: "", confirmPassword: "" });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not change your password.",
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const roles = (user?.roles ?? identity?.roles ?? []) as string[];

  return (
    <div className="flex flex-col gap-4 pb-12">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
        <div className="flex items-center gap-2 px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator
            orientation="vertical"
            className="mr-2 data-[orientation=vertical]:h-4"
          />
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <Link href="/dashboard">
                  <HomeIcon className="size-4" />
                </Link>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>Account</BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </div>
      </header>

      <div className="mx-auto w-full max-w-2xl space-y-6 px-4">
        <div className="flex items-center gap-4">
          <UserAvatar user={user ?? identity} className="size-14" />
          <div>
            <h1 className="text-2xl font-bold">
              {user?.name || user?.username || "Account"}
            </h1>
            <p className="text-muted-foreground text-sm">{user?.email}</p>
          </div>
        </div>

        {/* Profile ------------------------------------------------------- */}
        <Form {...profileForm}>
          <form onSubmit={profileForm.handleSubmit(saveProfile)}>
            <Card>
              <CardHeader>
                <CardTitle>Profile</CardTitle>
                <CardDescription>
                  How you appear across the app. Your username is part of how
                  you sign in.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={profileForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          value={field.value ?? ""}
                          placeholder="Your name"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={profileForm.control}
                  name="username"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Username</FormLabel>
                      <FormControl>
                        <Input {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={profileForm.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          value={field.value ?? ""}
                          type="email"
                        />
                      </FormControl>
                      <FormDescription>
                        Used to sign in and to reach you about your account.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
              <CardFooter className="justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    profileForm.reset({
                      name: user?.name ?? "",
                      username: user?.username ?? "",
                      email: user?.email ?? "",
                    })
                  }
                  disabled={!profileForm.formState.isDirty || savingProfile}
                >
                  Reset
                </Button>
                <Button
                  type="submit"
                  disabled={savingProfile || !profileForm.formState.isDirty}
                >
                  {savingProfile ? "Saving…" : "Save profile"}
                </Button>
              </CardFooter>
            </Card>
          </form>
        </Form>

        {/* Password ------------------------------------------------------ */}
        <Form {...passwordForm}>
          <form onSubmit={passwordForm.handleSubmit(savePassword)}>
            <Card>
              <CardHeader>
                <CardTitle>Password</CardTitle>
                <CardDescription>
                  Changing this does not sign your other sessions out.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={passwordForm.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>New password</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="password"
                          autoComplete="new-password"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={passwordForm.control}
                  name="confirmPassword"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Confirm new password</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="password"
                          autoComplete="new-password"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
              <CardFooter className="justify-end">
                <Button type="submit" disabled={savingPassword}>
                  {savingPassword ? "Changing…" : "Change password"}
                </Button>
              </CardFooter>
            </Card>
          </form>
        </Form>

        {/* Roles --------------------------------------------------------- */}
        <Card>
          <CardHeader>
            <CardTitle>Roles &amp; access</CardTitle>
            <CardDescription>
              What this account may do. Read-only here — only a platform
              operator can change a role, including their own.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/*
              This used to be an editable roles field. The API now refuses a
              self-assigned role outright (`canWriteRoles`), so leaving the
              control would have been a form that silently discarded what you
              typed — worse than not offering it.
            */}
            <div className="flex flex-wrap gap-1">
              {roles.length === 0 ? (
                <span className="text-muted-foreground text-sm">None</span>
              ) : (
                roles.map((role) => (
                  <Badge key={role} variant={roleBadgeVariant(role)}>
                    {roleLabel(role)}
                  </Badge>
                ))
              )}
            </div>
            <dl className="text-muted-foreground grid grid-cols-2 gap-2 text-sm">
              <dt>Member since</dt>
              <dd className="text-foreground">
                {user?.createdAt
                  ? dayjs(user.createdAt).format("D MMMM YYYY")
                  : "—"}
              </dd>
              <dt>Account ID</dt>
              <dd className="text-foreground">{user?.id ?? "—"}</dd>
            </dl>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
