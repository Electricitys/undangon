"use client";

import { FC, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type {
  ContentFieldControl,
  ContentFieldDef,
  ContentLayout,
} from "@repo/editor/content-fields";
import { groupContentFields } from "@repo/editor/content-fields";
import { Button } from "@repo/ui/components/ui/button";
import { Form } from "@repo/ui/components/ui/form";
import { Separator } from "@repo/ui/components/ui/separator";
import {
  buildContentSchema,
  ContentCompletionMeter,
  contentFormDefaults,
  ContentGroupFields,
} from "@/components/content-fields/content-form";
import { FormInput } from "@/components/pages/panel/form-input";
import type { FormInputProps } from "@/components/pages/panel/form-input/types";

const CONTROL_TO_INPUT: Record<ContentFieldControl, FormInputProps["type"]> = {
  text: "input",
  textarea: "textarea",
  number: "number",
  date: "date",
  datetime: "datetime",
  select: "select",
  boolean: "switch",
  color: "color",
  image: "asset",
  url: "input",
  repeater: "repeater",
};

/**
 * The *Preview form* sheet's body — the customer's form, rendered against the
 * designer's live, unsaved field list.
 *
 * It is honest by construction: the widgets are the panel form's `FormInput`
 * dispatcher and the arrangement is the shared `ContentGroupFields`, so there
 * is no second renderer to drift. What it deliberately is not is a save
 * surface — the values live in a throwaway local form seeded from the sample
 * defaults, and the one button is disabled and says so.
 *
 * Injected into the editor package through `contentFieldsPlugin`'s
 * `renderFormPreview` option (`editor-config.tsx`), the same seam as
 * `loadPresets`, because the editor package cannot import Refine-backed
 * widgets. Works in the template editor because that surface is inside the
 * panel's providers — the same reason `PluginAssetManager` can live there.
 */
const ContentFormPreview: FC<{
  fields: ContentFieldDef[];
  layout: ContentLayout;
}> = ({ fields, layout }) => {
  const schema = useMemo(() => buildContentSchema(fields), [fields]);
  const defaultValues = useMemo(() => contentFormDefaults(fields), [fields]);

  const form = useForm<Record<string, unknown>>({
    resolver: zodResolver(schema),
    defaultValues,
  });

  const watched = form.watch();
  const groups = groupContentFields(fields, layout);

  return (
    <Form {...form}>
      <form
        // A preview has nowhere to save to; swallowing the submit keeps Enter
        // in a text input from reloading the editor.
        onSubmit={(event) => event.preventDefault()}
        className="flex flex-col gap-8"
      >
        <ContentCompletionMeter fields={fields} values={watched} />

        {groups.map((group) => (
          <div key={group.name} className="flex flex-col gap-4">
            <div>
              <h3 className="text-sm font-medium">{group.name}</h3>
              {group.description && (
                <p className="text-muted-foreground mt-1 text-sm">
                  {group.description}
                </p>
              )}
              <Separator className="mt-2" />
            </div>

            <ContentGroupFields
              fields={group.fields}
              renderField={(field) => (
                <FormInput
                  // Same runtime-discriminant cast as the panel form — see the
                  // note there.
                  {...({
                    control: form.control,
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
                    fields: field.fields ?? [],
                    itemLabel: field.itemLabel,
                    minItems: field.minItems,
                    maxItems: field.maxItems,
                    className: "w-full",
                  } as FormInputProps<Record<string, unknown>>)}
                />
              )}
            />
          </div>
        ))}

        <div>
          <Button type="button" disabled title="This is a preview">
            Save content
          </Button>
          <p className="text-muted-foreground mt-2 text-xs">
            This is a preview — customers save here on their own invitation.
          </p>
        </div>
      </form>
    </Form>
  );
};

/**
 * Module-level and stable, as `contentFieldsPlugin` requires: the plugin array
 * is handed to GrapesJS, so a new identity per render would churn the editor.
 */
export const renderContentFormPreview = (
  fields: ContentFieldDef[],
  layout: ContentLayout,
) => <ContentFormPreview fields={fields} layout={layout} />;
