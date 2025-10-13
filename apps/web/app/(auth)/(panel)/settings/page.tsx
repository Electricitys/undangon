"use client";

import {
  CreateView,
  CreateViewHeader,
} from "@/components/refine-ui/views/create-view";
import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import { useCreate } from "@refinedev/core";
import { useForm } from "react-hook-form";
import { User } from "@/components/providers/payload-types";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@repo/ui/components/ui/form";
import * as z from "zod";
import { Input } from "@repo/ui/components/ui/input";
import { Button } from "@repo/ui/components/ui/button";
import { Separator } from "@repo/ui/components/ui/separator";
import {
  Tags,
  TagsContent,
  TagsEmpty,
  TagsItem,
  TagsTrigger,
  TagsValue,
} from "@repo/ui/components/ui/tags";
import useSelections from "@/components/hooks/use-selections";
import { useRouter } from "next/navigation";
import { SidebarTrigger } from "@repo/ui/components/ui/sidebar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@repo/ui/components/ui/breadcrumb";
import { ArrowLeftIcon, HomeIcon } from "lucide-react";
import Link from "next/link";
import { RefreshButton } from "@/components/refine-ui/buttons/refresh";
import { ThemeToggle } from "@/components/refine-ui/theme/theme-toggle";
import { ThemeSelect } from "@/components/refine-ui/theme/theme-select";
import { Label } from "@repo/ui/components/ui/label";

const settingSchema = z.object({
  email: z.email(),
  username: z.string(),
  password: z.string(),
  roles: z.array(z.number()).optional(),
});

const ROLE_OPTIONS = [
  { label: "SysAdmin", value: "system-admin" },
  { label: "Admin", value: "admin" },
  { label: "User", value: "user" },
  { label: "Designer", value: "designer" },
];

type SettingFormData = z.infer<typeof settingSchema>;

export default function SettingsPage() {
  const router = useRouter();
  const {
    mutate,
    mutation: { isPending },
  } = useCreate<SettingFormData>({
    resource: "users",
  });

  const form = useForm<SettingFormData>({
    resolver: zodResolver(settingSchema),
    defaultValues: {
      email: "",
      username: "",
    },
  });

  const selection = useSelections(ROLE_OPTIONS);

  const handleSubmit = (values: SettingFormData) => {
    console.log(values);
    mutate(
      { values },
      {
        onSettled(data: unknown) {
          const { id } = data as User;
          router.replace(`/users/show/${id}`);
        },
      }
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <header className="flex h-16 shrink-0 items-center gap-2 transition-[width,height] border-b ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
        <div className="flex items-center gap-2 px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator
            orientation="vertical"
            className="mr-2 data-[orientation=vertical]:h-4"
          />
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <Link href="/">
                  <HomeIcon className="size-4" />
                </Link>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>Settings</BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </div>
      </header>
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
      <LoadingOverlay loading={isPending}>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="px-11 flex flex-col gap-5"
          >
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => {
                return (
                  <FormItem className="max-w-md">
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input placeholder="Enter your email" {...field} />
                    </FormControl>
                  </FormItem>
                );
              }}
            />

            <FormField
              control={form.control}
              name="username"
              render={({ field }) => {
                return (
                  <FormItem className="max-w-md">
                    <FormLabel>Username</FormLabel>
                    <FormControl>
                      <Input placeholder="Enter your username" {...field} />
                    </FormControl>
                  </FormItem>
                );
              }}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => {
                return (
                  <FormItem className="max-w-md">
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Enter your password"
                        type="password"
                        {...field}
                      />
                    </FormControl>
                  </FormItem>
                );
              }}
            />

            <FormField
              control={form.control}
              name="roles"
              render={({ field }) => (
                <FormItem className="max-w-md">
                  <FormLabel>Roles</FormLabel>
                  <FormControl>
                    <Tags>
                      <TagsTrigger>
                        {selection.selected.map((role) => (
                          <TagsValue
                            key={role.value}
                            onRemove={() => selection.unSelect(role)}
                          >
                            {role.label}
                          </TagsValue>
                        ))}
                      </TagsTrigger>
                      <TagsContent>
                        <TagsEmpty />
                        {ROLE_OPTIONS.map((role) => (
                          <TagsItem
                            key={role.value}
                            value={role.value}
                            onSelect={() => selection.select(role)}
                          >
                            {role.label}
                          </TagsItem>
                        ))}
                      </TagsContent>
                    </Tags>
                  </FormControl>
                </FormItem>
              )}
            />

            <div className="flex space-x-2">
              <Button type="button" variant="outline">
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Creating..." : "Create User"}
              </Button>
            </div>

            <Separator />

            <h3 className="text-xl font-medium">Application Settings</h3>

            <FormItem className="max-w-md">
              <Label>Change Theme</Label>
              <ThemeSelect className="w-full" />
            </FormItem>
          </form>
        </Form>
      </LoadingOverlay>
    </div>
  );
}
