"use client";

import {
  CreateView,
  CreateViewHeader,
} from "@/components/refine-ui/views/create-view";
import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import { useCustomMutation, useList } from "@refinedev/core";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form } from "@repo/ui/components/ui/form";
import * as z from "zod";
import { Button } from "@repo/ui/components/ui/button";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Template } from "@/components/providers/payload-types";
import { FormInput } from "@/components/pages/panel/form-input";
import { fakerID_ID as faker } from "@faker-js/faker";
import { isDev } from "@/components/hooks/utils";
import { useSpace } from "@/components/providers/space-provider";
import { formatPrice, templateCategoryLabel } from "@/components/constants";
import {
  lockedFrom,
  UseTemplateDialog,
  type LockedDetail,
  type UsableTemplate,
} from "@/components/pages/panel/use-template-dialog";

const invitationSchema = z.object({
  title: z.string().min(10, "Must contain title. min: 10 words"),
  // `.min(1)` matters: an empty string used to pass, then `templates.find`
  // returned undefined and reading `template.data` threw.
  template: z.string().min(1, "Choose a template to start from."),
});

type InvitationFormData = z.infer<typeof invitationSchema>;

/** How a template's terms read in the picker, so a price is never a surprise. */
const templateOptionLabel = (template: Template): string => {
  const category = templateCategoryLabel(template.category);
  const model = template.listing?.model;
  if (model === "exclusive") {
    const price = formatPrice(
      template.listing?.priceCents,
      template.listing?.currency ?? "IDR",
    );
    return `${category} · ${template.title} — ${price}`;
  }
  if (model === "included") return `${category} · ${template.title} — with a plan`;
  return `${category} · ${template.title}`;
};

/**
 * Create an invitation from a template.
 *
 * **The copy happens on the server now.** This page used to fetch every public
 * template *with its project JSON*, assemble the new invitation in the browser and
 * POST the result — which meant the design of every template was handed to anyone
 * who opened this page, and the only thing standing between a user and a paid
 * template was the UI not offering it. It now posts a template id to
 * `POST /invitations/from-template`, which resolves the entitlement, copies `data`
 * itself and records the usage.
 *
 * The paid/locked outcomes are the same three the catalog handles, so both share
 * `UseTemplateDialog` rather than re-deriving them.
 */
export default function InvitationCreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeTeamId } = useSpace();

  /** Pre-selected when arriving from the catalog's "Use" button. */
  const presetTemplate = searchParams.get("template");

  const [locked, setLocked] = useState<{
    template: UsableTemplate;
    detail: LockedDetail;
  } | null>(null);

  const { mutateAsync: createFromTemplate, mutation } = useCustomMutation<{
    id: number;
  }>();

  const {
    result: { data: templates },
  } = useList<Template>({
    resource: "templates",
    pagination: { pageSize: 100 },
    filters: [{ field: "visibility", operator: "eq", value: "public" }],
    // Note what is *not* selected: `data`. The server does the copying, so the
    // browser never needs the project JSON — and for a priced template the field
    // gate would withhold it anyway.
    meta: { select: { title: true, category: true, listing: true } },
  });

  const templateOptions = useMemo(
    () =>
      templates.map((template) => ({
        label: templateOptionLabel(template),
        value: `${template.id}`,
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

  const handleSubmit = async (values: InvitationFormData) => {
    const template = templates.find(({ id }) => `${id}` === values.template);
    if (!template) {
      form.setError("template", {
        message: "That template is no longer available.",
      });
      return;
    }

    try {
      const res = await createFromTemplate({
        method: "post",
        url: "/invitations/from-template",
        values: {
          templateId: template.id,
          title: values.title,
          ...(activeTeamId ? { teamId: activeTeamId } : {}),
        },
        successNotification: false,
        errorNotification: false,
      });
      router.replace(`/invitations/edit/${res.data.id}`);
    } catch (err) {
      const detail = lockedFrom(err);
      if (detail) {
        // Hand off to the shared dialog, which owns the upgrade and purchase paths,
        // opened directly on the locked step — the user already asked once.
        setLocked({ template: template as UsableTemplate, detail });
        return;
      }
      toast.error(
        err instanceof Error ? err.message : "Could not create that invitation.",
      );
    }
  };

  return (
    <CreateView>
      <CreateViewHeader />
      <LoadingOverlay loading={mutation.isPending}>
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
              <Button type="button" variant="outline" asChild>
                <Link href="/catalog">Browse catalog</Link>
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? "Creating..." : "Create Invitation"}
              </Button>
            </div>
          </form>
        </Form>
      </LoadingOverlay>

      <UseTemplateDialog
        template={locked?.template ?? null}
        initialLocked={locked?.detail ?? null}
        open={Boolean(locked)}
        onOpenChange={(open) => !open && setLocked(null)}
      />
    </CreateView>
  );
}
