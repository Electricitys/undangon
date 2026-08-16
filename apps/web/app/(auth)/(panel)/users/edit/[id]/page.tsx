"use client";

import { useUpdate, type BaseRecord, type HttpError } from "@refinedev/core";
import { useForm as useRefineForm } from "@refinedev/react-hook-form";
import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import { useParams } from "next/navigation";
import * as z from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form } from "@repo/ui/components/ui/form";
import { useForm } from "react-hook-form";
import { Separator } from "@repo/ui/components/ui/separator";
import { ROLE_OPTIONS } from "@/components/constants";
import { Button } from "@repo/ui/components/ui/button";
import {
  EditView,
  EditViewHeader,
} from "@/components/refine-ui/views/edit-view";
import { FormInput } from "@/components/pages/panel/form-input";

const userSchema = z.object({
  avatarAsset: z.string().optional(),
  name: z.string(),
  email: z.email(),
  username: z.string().min(3),
  roles: z
    .array(z.union([z.number(), z.string()]))
    .min(1)
    .optional(),
});

const passwordSchema = z.object({
  password: z.string().optional(),
  confirm_password: z.string(),
});

type UserFormData = z.infer<typeof userSchema>;
type PasswordFormData = z.infer<typeof passwordSchema>;

/**
 * Fills the nullable columns the form treats as required-with-a-default, once,
 * at the edge of the query — `useForm` seeds registered fields straight from the
 * record, and a null reaching an `<input value>` makes it uncontrolled.
 */
const normalizeUser = (record: BaseRecord) => ({
  ...record,
  email: record.email || "",
  name: record.name || "",
  username: record.username || "",
  roles: record.roles || [],
});

export default function UserEdit() {
  const { id } = useParams();

  // One hook, not two: `useForm` owns both the record query and the field state,
  // and seeds the registered fields as soon as the query resolves — replacing
  // the `form.reset(...)` effect this page used to need.
  const {
    refineCore: {
      onFinish,
      formLoading,
      mutation: { isPending },
    },
    ...form
  } = useRefineForm<BaseRecord, HttpError, UserFormData>({
    resolver: zodResolver(userSchema),
    refineCoreProps: {
      redirect: "list",
      resource: "users",
      action: "edit",
      id: id as string,
      queryOptions: {
        select: (response) => ({
          ...response,
          data: normalizeUser(response.data),
        }),
      },
    },
  });

  // Stays plain react-hook-form with its own mutation: it has no record to load,
  // and a password change writes a different set of fields than the profile —
  // routing it through the profile form's `onFinish` only worked while that
  // callback was untyped.
  const passwordForm = useForm<PasswordFormData>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: "", confirm_password: "" },
  });
  const {
    mutate: updateUser,
    mutation: { isPending: savingPassword },
  } = useUpdate();

  const handleSubmit = (values: UserFormData) => {
    onFinish({
      email: values.email,
      username: values.username,
      name: values.name,
      roles: values.roles,
    });
  };

  const handleSubmitPassword = (values: PasswordFormData) => {
    updateUser(
      {
        resource: "users",
        id: id as string,
        values: { password: values.password },
      },
      { onSuccess: () => passwordForm.reset() },
    );
  };

  return (
    <EditView>
      <EditViewHeader />
      <LoadingOverlay loading={formLoading}>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="px-12 flex flex-col gap-5"
          >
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
              <Button type="submit" disabled={isPending}>
                {isPending ? "Updating..." : "Update User"}
              </Button>
            </div>
          </form>
        </Form>
        <Separator className="my-6" />
        {/* Its own provider: `FormField` takes `control` explicitly, but
            `FormMessage` reads errors from context — under the profile form's
            provider the password fields could never surface a validation error. */}
        <Form {...passwordForm}>
          <form
            onSubmit={passwordForm.handleSubmit(handleSubmitPassword)}
            className="px-12 flex flex-col gap-5 mb-36"
          >
            <h2 className="text-xl font-medium">Change password</h2>

            <FormInput
              control={passwordForm.control}
              name="password"
              type="input"
              label="New Password"
              placeholder="Enter your Password"
            />
            <FormInput
              control={passwordForm.control}
              name="confirm_password"
              type="input"
              label="Confirm Password"
              placeholder="Enter your Confirm Password"
            />
            <div className="flex space-x-2">
              <Button type="submit" disabled={savingPassword}>
                {savingPassword ? "Updating..." : "Update password"}
              </Button>
            </div>
          </form>
        </Form>
      </LoadingOverlay>
    </EditView>
  );
}
