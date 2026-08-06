"use client";

import { FC, useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { useCustomMutation, useList } from "@refinedev/core";
import { toast } from "sonner";
import {
  ContentFieldControl,
  ContentFieldDef,
  readContentFields,
} from "@repo/editor/content-fields";
import { Button } from "@repo/ui/components/ui/button";
import { Form } from "@repo/ui/components/ui/form";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { Separator } from "@repo/ui/components/ui/separator";
import { Media } from "@/components/providers/payload-types";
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
  image: "image",
  url: "input",
};

const UNGROUPED = "Details";

/**
 * The customer's side of the content-fields contract: a plain form built from
 * whatever the designer declared on the template.
 *
 * This is the point of the whole feature — a customer personalises their
 * invitation by filling in names, photos and dates, without having to drive a
 * drag-and-drop editor. Values are saved to `invitations.contentValues` and
 * merged into the reserved `content` data source at render time, so the
 * published page updates without touching the design.
 */
export const InvitationContentForm: FC<{
  invitationId: string | number;
  /** The invitation's GrapesJS project, which carries the field definitions. */
  data: unknown;
  contentValues?: Record<string, unknown> | null;
  onSaved?: () => void;
}> = ({ invitationId, data, contentValues, onSaved }) => {
  const fields = useMemo(() => readContentFields(data), [data]);

  // Images are chosen from the user's existing library; the headless renderer
  // writes the URL straight into `img src`, so URLs are what we store.
  const needsMedia = fields.some((f) => f.control === "image");
  const { result: media, query: mediaQuery } = useList<Media>({
    resource: "media",
    pagination: { pageSize: 200 },
    queryOptions: { enabled: needsMedia },
  });

  const imageOptions = useMemo(
    () =>
      (media?.data ?? [])
        .filter((m) => !!m.url)
        .map((m) => ({ label: m.alt || m.filename || `#${m.id}`, value: m.url! })),
    [media],
  );

  const defaultValues = useMemo(() => {
    const values: Record<string, unknown> = {};
    for (const field of fields) {
      const stored = contentValues?.[field.name];
      values[field.name] =
        stored ?? field.default ?? (field.control === "boolean" ? false : "");
    }
    return values;
  }, [fields, contentValues]);

  const form = useForm<Record<string, unknown>>({ defaultValues });

  // Re-seed when the record loads or the designer's field list changes.
  useEffect(() => {
    form.reset(defaultValues);
  }, [defaultValues, form]);

  const { mutateAsync, mutation } = useCustomMutation();

  const handleSubmit = async (values: Record<string, unknown>) => {
    // Only send declared fields, so a stale key from an earlier template version
    // cannot linger in the stored answers.
    const payload: Record<string, unknown> = {};
    for (const field of fields) payload[field.name] = values[field.name] ?? "";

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

  // Preserve the designer's ordering while collecting fields into sections.
  const groups = fields.reduce<{ name: string; fields: ContentFieldDef[] }[]>(
    (acc, field) => {
      const name = field.group || UNGROUPED;
      const group = acc.find((g) => g.name === name);
      if (group) group.fields.push(field);
      else acc.push({ name, fields: [field] });
      return acc;
    },
    [],
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="flex flex-col gap-8">
        {groups.map((group) => (
          <div key={group.name} className="flex flex-col gap-4">
            <div>
              <h3 className="text-sm font-medium">{group.name}</h3>
              <Separator className="mt-2" />
            </div>
            {group.fields.map((field) => (
              <FormInput
                key={field.name}
                // `FormInput`'s props are a discriminated union on `type`, and
                // `type` here is computed from the designer's schema at runtime.
                // TypeScript cannot narrow a dynamic discriminant, so the union
                // collapses to the base member and rejects `options`. The cast is
                // the narrowing we can prove but it cannot.
                {...({
                  control: form.control,
                  name: field.name,
                  type: CONTROL_TO_INPUT[field.control],
                  label: field.label + (field.required ? " *" : ""),
                  helperText: field.helpText,
                  placeholder: field.placeholder,
                  loading: field.control === "image" && mediaQuery.isLoading,
                  options:
                    field.control === "image"
                      ? imageOptions
                      : (field.options ?? []).map((o) => ({ label: o, value: o })),
                  className: "w-full max-w-xl",
                } as FormInputProps<Record<string, unknown>>)}
              />
            ))}
          </div>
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
