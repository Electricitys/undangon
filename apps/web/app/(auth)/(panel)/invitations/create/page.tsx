"use client";

import {
  CreateView,
  CreateViewHeader,
} from "@/components/refine-ui/views/create-view";
import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import { useCreate, useGetIdentity, useList } from "@refinedev/core";
import { useForm } from "react-hook-form";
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
import { useRouter } from "next/navigation";
import { Template } from "@/components/providers/payload-types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";

const invitationSchema = z.object({
  title: z.string(),
  template: z.string(),
});

type InvitationFormData = z.infer<typeof invitationSchema>;

export default function TemplateCreatePage() {
  const router = useRouter();
  const {
    mutate,
    mutation: { isPending },
  } = useCreate<InvitationFormData>({
    resource: "invitations",
  });

  const {
    result: { data: templates },
  } = useList<Template>({ resource: "templates" });

  const templateOptions = templates.map(({ id, title }) => {
    return {
      label: title,
      value: `${id}`,
    };
  });

  const form = useForm<InvitationFormData>({
    resolver: zodResolver(invitationSchema),
    defaultValues: {
      title: "",
    },
  });

  const handleSubmit = (values: InvitationFormData) => {
    const template = templates.find(
      ({ id }) => `${id}` === values.template
    ) as Template;

    mutate(
      {
        values: {
          title: values.title,
          data: template.data,
        },
      },
      {
        onSettled(data: unknown) {
          const { id } = data as Template;
          router.replace(`/invitations/show/${id}`);
        },
      }
    );
  };

  return (
    <CreateView>
      <CreateViewHeader />
      <LoadingOverlay loading={isPending}>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="px-4 flex flex-col gap-5"
          >
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => {
                return (
                  <FormItem>
                    <FormLabel>Title</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Enter your template title"
                        {...field}
                      />
                    </FormControl>
                  </FormItem>
                );
              }}
            />

            <FormField
              control={form.control}
              name="template"
              render={({ field }) => {
                return (
                  <FormItem>
                    <FormLabel>Template</FormLabel>
                    <FormControl>
                      <Select {...field}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select your base template" />
                        </SelectTrigger>
                        <SelectContent>
                          {templateOptions.map(({ label, value }) => (
                            <SelectItem key={value} value={value}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormControl>
                  </FormItem>
                );
              }}
            />

            <div className="flex justify-end space-x-2">
              <Button type="button" variant="outline">
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Creating..." : "Create Template"}
              </Button>
            </div>
          </form>
        </Form>
      </LoadingOverlay>
    </CreateView>
  );
}
