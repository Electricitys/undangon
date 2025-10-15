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
import { FormInput } from "@/components/pages/panel/form-input";

const userSchema = z.object({
  avatarAsset: z.number().optional(),
  email: z.email(),
  name: z.string().optional(),
  username: z.string(),
  password: z.string().optional(),
  password_confirm: z.string().optional(),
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

  const defaultValues = query?.data?.data as unknown as User;

  const form = useForm<UserFormData>({
    resolver: zodResolver(userSchema),
  });

  const handleSubmit = (type: "password" | "general", values: UserFormData) => {
    console.log("Submit", values);
    switch (type) {
      case "general": {
        onFinish({
          email: values.email,
          username: values.username,
          name: values.name,
        });
        break;
      }
      case "password": {
        onFinish({
          password: values.password,
        });
        break;
      }
    }
  };

  useEffect(() => {
    // if (form.formState.isDirty) return;
    if (!defaultValues) return;
    form.reset({
      email: defaultValues.email || "",
      name: defaultValues.name || "",
      username: defaultValues.username || "",
      roles: defaultValues.roles || [],
    });
  }, [defaultValues]);

  return (
    <EditView>
      <EditViewHeader />
      <LoadingOverlay loading={formLoading}>
        <Form {...form}>
          <form className="px-4 flex flex-col gap-5 mb-36">
            <FormInput
              control={form.control}
              name="email"
              type="input"
              label="Email"
              placeholder="Enter your email"
            />
            <FormInput
              control={form.control}
              name="username"
              type="input"
              label="Username"
              placeholder="Enter your username"
            />
            <FormInput
              control={form.control}
              name="name"
              type="input"
              label="Name"
              placeholder="Enter your Name"
            />

            <FormInput
              control={form.control}
              type="tags"
              name="roles"
              label="Roles"
              placeholder="Select some roles"
              options={ROLE_OPTIONS}
            />

            <div className="flex space-x-2">
              <Button type="button" variant="outline">
                Cancel
              </Button>
              <Button
                type="submit"
                onClick={form.handleSubmit((v) => handleSubmit("general", v))}
                disabled={isPending}
              >
                {isPending ? "Updating..." : "Update User"}
              </Button>
            </div>

            <Separator />

            <h2 className="text-xl font-medium">Change password</h2>

            <FormInput
              control={form.control}
              name="password"
              type="input"
              label="New Password"
              placeholder="Enter your Password"
            />
            <FormInput
              control={form.control}
              name="password_confirm"
              type="input"
              label="Confirm Password"
              placeholder="Enter your Confirm Password"
            />
            <div className="flex space-x-2">
              <Button
                type="submit"
                onClick={form.handleSubmit((v) => handleSubmit("password", v))}
                disabled={isPending}
              >
                {isPending ? "Updating..." : "Update password"}
              </Button>
            </div>
          </form>
        </Form>
      </LoadingOverlay>
    </EditView>
  );
}
