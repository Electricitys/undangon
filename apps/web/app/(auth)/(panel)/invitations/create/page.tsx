"use client";

import {
  CreateView,
  CreateViewHeader,
} from "@/components/refine-ui/views/create-view";
import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import { useCreate, useList } from "@refinedev/core";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form } from "@repo/ui/components/ui/form";
import * as z from "zod";
import { Button } from "@repo/ui/components/ui/button";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { contentFieldDefaults } from "@repo/editor/content-fields";
import { Invitation, Template } from "@/components/providers/payload-types";
import { FormInput } from "@/components/pages/panel/form-input";
import { fakerID_ID as faker } from "@faker-js/faker";
import { isDev } from "@/components/hooks/utils";
import { useSpace } from "@/components/providers/space-provider";
import { templateCategoryLabel } from "@/components/constants";

const invitationSchema = z.object({
  title: z.string().min(10, "Must contain title. min: 10 words"),
  // `.min(1)` matters: an empty string used to pass, then `templates.find`
  // returned undefined and reading `template.data` threw.
  template: z.string().min(1, "Choose a template to start from."),
});

type InvitationFormData = z.infer<typeof invitationSchema>;

export default function InvitationCreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeTeamId } = useSpace();

  /** Pre-selected when arriving from the catalog's "Use" button. */
  const presetTemplate = searchParams.get("template");

  const {
    mutate,
    mutation: { isPending },
  } = useCreate<Invitation>({
    resource: "invitations",
  });

  const {
    result: { data: templates },
  } = useList<Template>({
    resource: "templates",
    pagination: { pageSize: 100 },
    filters: [{ field: "visibility", operator: "eq", value: "public" }],
    meta: { select: { title: true, category: true, data: true } },
  });

  const templateOptions = useMemo(
    () =>
      templates.map(({ id, title, category }) => ({
        label: `${templateCategoryLabel(category)} · ${title}`,
        value: `${id}`,
      })),
    [templates],
  );

  const form = useForm<InvitationFormData>({
    resolver: zodResolver(invitationSchema),
    defaultValues: {
      title: isDev ? faker.book.title() : "",
      template: presetTemplate ?? "",
    },
  });

  // The catalog links here with `?template=<id>`; seed the select once the list
  // has loaded so the option actually exists.
  useEffect(() => {
    if (presetTemplate && templates.length > 0) {
      form.setValue("template", presetTemplate);
    }
  }, [presetTemplate, templates.length, form]);

  const handleSubmit = (values: InvitationFormData) => {
    const template = templates.find(({ id }) => `${id}` === values.template);
    if (!template) {
      form.setError("template", { message: "That template is no longer available." });
      return;
    }

    mutate(
      {
        values: {
          title: values.title,
          // Copy-on-use: the design is snapshotted, not linked, so later
          // template edits never disturb a live invitation. `state` is reset
          // because a published template's project carries
          // `state: 'production'`, which would otherwise make the new
          // invitation live at `/i/[slug]` before the customer had touched it.
          // Defence in depth — `invitationStateBeforeChange` is the authority.
          data: { ...(template.data as object), state: "draft" },
          // Provenance back-reference — not a live dependency.
          template: template.id,
          // Pre-fill the content form with the designer's placeholders, so the
          // published page never renders blank before the customer gets to it.
          contentValues: contentFieldDefaults(template.data),
          ...(activeTeamId ? { team: activeTeamId } : {}),
        },
      },
      {
        onSettled(data) {
          const { id } = data?.data as Invitation;
          router.replace(`/invitations/edit/${id}`);
        },
      },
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
            <FormInput
              control={form.control}
              type="input"
              name="title"
              label="Title"
              placeholder="Enter your invitation title"
            />

            <FormInput
              control={form.control}
              type="select"
              name="template"
              label="Template"
              placeholder="Choose your template"
              options={templateOptions}
              description="Browse the full catalog to preview templates before choosing."
            />

            <div className="flex space-x-2 mt-4">
              <Button type="button" variant="outline">
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Creating..." : "Create Invitation"}
              </Button>
            </div>
          </form>
        </Form>
      </LoadingOverlay>
    </CreateView>
  );
}
