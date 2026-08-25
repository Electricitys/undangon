"use client";

import { FC, useCallback, useEffect, useState } from "react";
import { useEditorMaybe } from "@grapesjs/react";
import type { DataRecord } from "grapesjs";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@repo/ui/components/ui/field";
import { Separator } from "@repo/ui/components/ui/separator";
import {
  ContentFieldDef,
  groupContentFields,
} from "../../content-fields";
import { RecordWriterProvider } from "../../data-sources/record-writer";
import { fieldRendererFor } from "../DataSources/data-source-manager/fields/registry";
import { useContentFields } from "./provider";
import { SampleRepeaterField } from "./sample-repeater";

/**
 * Sample mode — the designer fills in dummy content and the canvas follows.
 *
 * The point is that this is not a preview toy: whatever is typed here **is** the
 * field's `default`, which is what `contentFieldDefaults` seeds a customer's
 * `contentValues` from on copy-on-use. So making the template look right while
 * designing is the same act as making a customer's invitation start out complete
 * instead of blank. One value, two jobs — see ADR 0010.
 *
 * Scalar fields render through the ordinary `FieldRegistry`, wrapped in a
 * {@link RecordWriterProvider} that redirects each write to `setSampleValue` so it
 * persists as well as painting. Repeatable fields cannot use that path (a cell is
 * an array element, not a record field), so they go through
 * {@link SampleRepeaterField}.
 *
 * Grouped by `field.group` through the same helper the customer's Content tab
 * uses, because this form's whole job is to show a designer what a customer sees.
 */
export const SampleContentPanel: FC = () => {
  const editor = useEditorMaybe();
  const { fields, layout, contentRecord, setSampleValue } = useContentFields();
  const record = contentRecord();

  // Repeater rows are read straight off the record rather than held in state, so
  // undo, the Data Sources panel and a project reload all show up here. The
  // counter exists only to re-read after our own writes: `record.set` mutates in
  // place, so React has no way to notice on its own.
  const [, bump] = useState(0);
  useEffect(() => {
    if (!record) return;
    const onChange = () => bump((n) => n + 1);
    record.on("change", onChange);
    return () => {
      record.off("change", onChange);
    };
  }, [record]);

  /**
   * Redirects every bound scalar input's write into the dual write.
   *
   * `mode` is passed straight through, which is the whole of this panel's part in
   * [ADR 0033]: a live keystroke reaches `setSampleValue` with `commit: false` and
   * paints the canvas only, while blur reaches it with `commit: true` and persists
   * the value as the field's `default`. The inputs themselves know nothing about
   * either — the cadence is `useRecordField`'s and the cost is this panel's.
   */
  const write = useCallback(
    (
      _record: unknown,
      attributes: Record<string, unknown>,
      mode?: { commit?: boolean },
    ) => {
      for (const [name, value] of Object.entries(attributes)) {
        setSampleValue(name, value, mode);
      }
    },
    [setSampleValue],
  );

  if (!editor || !record) return null;

  if (fields.length === 0) {
    return (
      <Empty className="p-4">
        <EmptyHeader>
          <EmptyTitle className="text-sm">Nothing to fill in yet</EmptyTitle>
          <EmptyDescription className="text-xs">
            Declare a field or two in the <strong>Fields</strong> tab, then come
            back here to type the content you want the design to show.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-2">
      <p className="text-muted-foreground text-xs">
        What you type here is what the design shows while you work — and what a
        customer&apos;s invitation starts out with.
      </p>

      <RecordWriterProvider write={write}>
        {groupContentFields(fields, layout).map((group) => (
          <div key={group.name} className="flex flex-col gap-3">
            <div>
              <h3 className="text-xs font-medium">{group.name}</h3>
              {group.description && (
                <p className="text-muted-foreground text-xs">{group.description}</p>
              )}
              <Separator className="mt-1" />
            </div>

            {group.fields.map((field) =>
              field.control === "repeater" ? (
                <SampleRepeaterField
                  key={field.name}
                  field={field}
                  value={record.get(field.name)}
                  onChange={(rows, mode) =>
                    setSampleValue(field.name, rows, mode)
                  }
                />
              ) : (
                <ScalarSampleField
                  key={field.name}
                  field={field}
                  record={record}
                />
              ),
            )}
          </div>
        ))}
      </RecordWriterProvider>
    </div>
  );
};

const ScalarSampleField: FC<{
  field: ContentFieldDef;
  record: DataRecord;
}> = ({ field, record }) => {
  // Rebuilt from the field so the control gets its `placeholder` and `options`
  // without a second copy of the schema being threaded through the panel.
  const schema = field as unknown as Record<string, unknown>;
  const Control = fieldRendererFor(schema);

  return (
    <Field>
      <FieldLabel className="text-xs">
        {field.label}
        {field.required && <span className="text-destructive"> *</span>}
      </FieldLabel>
      <Control record={record} name={field.name} schema={schema} />
      {field.helpText && (
        <FieldDescription className="text-xs">{field.helpText}</FieldDescription>
      )}
    </Field>
  );
};
