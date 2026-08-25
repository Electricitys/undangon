"use client";

import { FC, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import { ChevronDownIcon } from "lucide-react";
import {
  ContentFieldControl,
  ContentFieldDef,
  groupContentFields,
  readContentFields,
  readContentLayoutFromProject,
} from "@repo/editor/content-fields";
import { Button } from "@repo/ui/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@repo/ui/components/ui/collapsible";
import { Form } from "@repo/ui/components/ui/form";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { Separator } from "@repo/ui/components/ui/separator";
import { cn } from "@repo/ui/lib/utils";
import {
  buildContentSchema,
  ContentCompletionMeter,
  contentFormDefaults,
  ContentGroupFields,
} from "@/components/content-fields/content-form";
import { FormInput } from "@/components/pages/panel/form-input";
import type { FormInputProps } from "@/components/pages/panel/form-input/types";

/** Maps a designer's control choice onto a `FormInput` type. */
const CONTROL_TO_INPUT: Record<ContentFieldControl, FormInputProps["type"]> = {
  text: "input",
  textarea: "textarea",
  number: "number",
  date: "date",
  datetime: "datetime",
  select: "select",
  boolean: "switch",
  color: "color",
  // The full asset library rather than a preloaded dropdown, so a customer can
  // upload the photo they actually want without leaving the form.
  image: "asset",
  url: "input",
  repeater: "repeater",
};

/**
 * The customer's side of the content-fields contract: a plain form built from
 * whatever the designer declared on the template.
 *
 * This is the point of the whole feature — a customer personalises their
 * invitation by filling in names, photos and dates, without having to drive a
 * drag-and-drop editor. Values are saved to `invitations.contentValues` and
 * merged into the reserved `content` data source at render time, so the
 * published page updates without touching the design.
 *
 * Validation, defaults, the meter and the width grid all come from
 * `components/content-fields/content-form.tsx`, which the anonymous onboarding
 * wizard shares — the two surfaces cannot disagree about the form's shape, only
 * about which inputs paint it (this one injects the Refine-backed `FormInput`;
 * a public page cannot).
 */
export const InvitationContentForm: FC<{
  invitationId: string | number;
  /** The invitation's GrapesJS project, which carries the field definitions. */
  data: unknown;
  contentValues?: Record<string, unknown> | null;
  onSaved?: () => void;
}> = ({ invitationId, data, contentValues, onSaved }) => {
  const fields = useMemo(() => readContentFields(data), [data]);
  const layout = useMemo(() => readContentLayoutFromProject(data), [data]);
  const schema = useMemo(() => buildContentSchema(fields), [fields]);

  const defaultValues = useMemo(
    () => contentFormDefaults(fields, contentValues),
    [fields, contentValues],
  );

  const form = useForm<Record<string, unknown>>({
    resolver: zodResolver(schema),
    defaultValues,
  });

  // Re-seed when the record loads or the designer's field list changes.
  useEffect(() => {
    form.reset(defaultValues);
  }, [defaultValues, form]);

  // Watched so the meter tracks typing, not just the last save.
  const watched = form.watch();

  const { mutateAsync, mutation } = useCustomMutation();

  const handleSubmit = async (values: Record<string, unknown>) => {
    // Only send declared fields, so a stale key from an earlier template version
    // cannot linger in the stored answers.
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      // The fallback has to match the field's own shape. A repeater defaulting
      // to `""` would be stored as a string, and GrapesJS' `getDataSourceItems`
      // spreads a non-array into an object — so a never-touched gallery would
      // publish one ghost row per character.
      const empty = field.control === "repeater" ? [] : "";
      payload[field.name] = values[field.name] ?? empty;
    }

    try {
      await mutateAsync({
        method: "patch",
        url: `/invitations/update-invitation/${invitationId}`,
        values: { contentValues: payload },
      });
      toast.success("Content saved", {
        richColors: true,
        description: "Your invitation has been updated.",
      });
      onSaved?.();
    } catch {
      toast.error("Could not save your content", {
        richColors: true,
        description: "Please try again.",
      });
    }
  };

  if (fields.length === 0) {
    return (
      <Empty className="py-12">
        <EmptyHeader>
          <EmptyTitle>Nothing to fill in</EmptyTitle>
          <EmptyDescription>
            This template doesn&apos;t define any content fields, so everything is
            edited directly in the designer.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  // Shared with the designer's Sample form and the onboarding wizard, so no
  // two surfaces can show the same fields in a different order.
  const groups = groupContentFields(fields, layout);

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(handleSubmit)}
        className="flex max-w-xl flex-col gap-8"
      >
        <ContentCompletionMeter fields={fields} values={watched} />

        {groups.map((group) => (
          <ContentFieldGroup
            key={group.name}
            name={group.name}
            description={group.description}
            fields={group.fields}
            control={form.control}
          />
        ))}

        <div>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving..." : "Save content"}
          </Button>
        </div>
      </form>
    </Form>
  );
};

const ContentFieldGroup: FC<{
  name: string;
  description?: string;
  fields: ContentFieldDef[];
  control: ReturnType<typeof useForm<Record<string, unknown>>>["control"];
}> = ({ name, description, fields, control }) => {
  const [open, setOpen] = useState(true);

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="flex flex-col gap-4">
      <div>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <h3 className="text-sm font-medium">{name}</h3>
            <ChevronDownIcon
              className={cn(
                "size-4 text-muted-foreground transition-transform",
                !open && "-rotate-90",
              )}
            />
          </button>
        </CollapsibleTrigger>
        {description && (
          <p className="text-muted-foreground mt-1 text-sm">{description}</p>
        )}
        <Separator className="mt-2" />
      </div>

      <CollapsibleContent>
        <ContentGroupFields
          fields={fields}
          renderField={(field) => (
            <FormInput
              // `FormInput`'s props are a discriminated union on `type`, and
              // `type` here is computed from the designer's schema at runtime.
              // TypeScript cannot narrow a dynamic discriminant, so the union
              // collapses to the base member and rejects `options`. The cast is
              // the narrowing we can prove but it cannot.
              {...({
                control,
                name: field.name,
                type: CONTROL_TO_INPUT[field.control],
                label: field.label,
                required: field.required,
                helperText: field.helpText,
                placeholder: field.placeholder,
                options: (field.options ?? []).map((o) => ({
                  label: o,
                  value: o,
                })),
                // Repeater-only, and inert for every other type.
                fields: field.fields ?? [],
                itemLabel: field.itemLabel,
                minItems: field.minItems,
                maxItems: field.maxItems,
                className: "w-full",
              } as FormInputProps<Record<string, unknown>>)}
            />
          )}
        />
      </CollapsibleContent>
    </Collapsible>
  );
};
