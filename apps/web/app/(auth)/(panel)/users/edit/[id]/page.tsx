"use client";

import {
  useUpdate,
  useForm as useFormDispatch,
  useApiUrl,
} from "@refinedev/core";
import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import {
  ShowView,
  ShowViewHeader,
} from "@/components/refine-ui/views/show-view";
import { useParams, useRouter } from "next/navigation";
import * as z from "zod";
import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@repo/ui/components/ui/form";
import { useForm } from "react-hook-form";
import { User } from "@/components/providers/payload-types";
import { Input } from "@repo/ui/components/ui/input";
import { Separator } from "@repo/ui/components/ui/separator";
import {
  Tags,
  TagsContent,
  TagsEmpty,
  TagsItem,
  TagsTrigger,
  TagsValue,
} from "@repo/ui/components/ui/tags";
import { ROLE_OPTIONS } from "@/components/constants";
import useSelections from "@/components/hooks/use-selections";
import { Button } from "@repo/ui/components/ui/button";
import {
  EditView,
  EditViewHeader,
} from "@/components/refine-ui/views/edit-view";

const userSchema = z.object({
  email: z.email(),
  username: z.string(),
  password: z.string(),
  password_confirm: z.string(),
  roles: z.array(z.string()).optional(),
});

type UserFormData = z.infer<typeof userSchema>;

export default function UserEdit() {
  const router = useRouter();
  const { id } = useParams();
  const {
    onFinish,
    formLoading,
    mutation: { isPending, mutate },
    query,
  } = useFormDispatch<UserFormData>({
    redirect: "list",
    resource: "users",
    action: "edit",
    id: id as string,
  });
  const selection = useSelections(ROLE_OPTIONS.map(({ value }) => value));

  const defaultValues = query?.data?.data as unknown as User;

  const form = useForm<UserFormData>({
    resolver: zodResolver(userSchema),
    defaultValues: {},
  });

  const handleSubmit = (values: UserFormData) => {
    console.log("Submit", values);
    onFinish({
      values: {
        email: values.email,
        username: values.username,
        password: values.password,
      },
    });
  };

  useEffect(() => {
    // if (form.formState.isDirty) return;
    // console.log(defaultValues, form.formState.isDirty);
    if (!defaultValues) return;
    console.log(defaultValues);
    form.setValue("email", defaultValues.email || "");
    form.setValue("username", defaultValues.username || "");
    selection.setSelected(defaultValues.roles || []);
  }, [defaultValues]);

  return (
    <EditView>
      <EditViewHeader />
      <LoadingOverlay loading={formLoading}>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="px-4 flex flex-col gap-5"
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
              name="password_confirm"
              render={({ field }) => {
                return (
                  <FormItem className="max-w-md">
                    <FormLabel>Confirm Password</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Re-enter your password"
                        type="password"
                        {...field}
                      />
                    </FormControl>
                  </FormItem>
                );
              }}
            />

            <Separator />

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
                            key={role}
                            onRemove={() => selection.unSelect(role)}
                          >
                            {
                              ROLE_OPTIONS.find(({ value }) => role === value)
                                ?.label
                            }
                          </TagsValue>
                        ))}
                      </TagsTrigger>
                      <TagsContent>
                        <TagsEmpty />
                        {ROLE_OPTIONS.map((role) => (
                          <TagsItem
                            key={role.value}
                            value={role.value}
                            onSelect={() => selection.select(role.value)}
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
                {isPending ? "Updating..." : "Update User"}
              </Button>
            </div>
          </form>
        </Form>
      </LoadingOverlay>
    </EditView>
  );
}
