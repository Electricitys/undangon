"use client";

import { FC, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Control,
  Controller,
  useFieldArray,
  useForm,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ImageIcon,
  Loader2Icon,
  PlusIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import {
  ContentFieldDef,
  ContentSubFieldDef,
  groupContentFields,
  repeaterRowDefaults,
} from "@repo/editor/content-fields";
import { Button } from "@repo/ui/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@repo/ui/components/ui/field";
import { Input } from "@repo/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { Switch } from "@repo/ui/components/ui/switch";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { cn } from "@repo/ui/lib/utils";
import {
  buildContentSchema,
  ContentCompletionMeter,
  contentFormDefaults,
  ContentGroupFields,
} from "@/components/content-fields/content-form";
import type { MarketplaceContentFields } from "@/components/pages/public/marketplace-data";
import { clientSDK } from "@/components/providers/client-sdk";
import {
  clearStartDraft,
  readStartDraft,
  saveStartDraft,
  sweepStartDrafts,
} from "./start-draft";

/**
 * The anonymous onboarding wizard — the funnel's middle.
 *
 * A visitor picked a template on `/marketplace` and lands here to fill in the
 * designer's content fields before they have an account: one step per section,
 * in the designer's order, with the designer's descriptions as subtitles
 * (`groupContentFields` — the same derivation every other content-form surface
 * uses). Submitting is where the account happens: the draft is parked in
 * localStorage, the visitor goes through `/register?to=<this page>?resume=1`,
 * and on return the form auto-creates the invitation with what they typed.
 *
 * The inputs here are deliberately plain shadcn widgets, not the panel's
 * `FormInput` dispatcher — that pulls Refine hooks and the authed asset
 * library, and this page has neither a Refine provider nor a session. For the
 * same reason **image fields are deferred**: there is no library to pick from
 * and no team to upload into, so they are filtered out of the form and the
 * schema, keep their designer defaults, and get filled in on the Content tab
 * after registration — the form says so where each would have been.
 */
export const OnboardingForm: FC<{
  template: MarketplaceContentFields;
  isAuth: boolean;
  resume: boolean;
}> = ({ template, isAuth, resume }) => {
  const router = useRouter();

  /** Image fields deferred; a repeater keeps its non-image columns. */
  const { fields, imageCount } = useMemo(() => {
    let images = 0;
    const visible: ContentFieldDef[] = [];
    for (const field of template.fields) {
      if (field.control === "image") {
        images += 1;
        continue;
      }
      if (field.control === "repeater") {
        const columns = (field.fields ?? []).filter(
          (sub) => sub.control !== "image",
        );
        images += (field.fields?.length ?? 0) - columns.length;
        // A repeater whose every column is a photo (a gallery) has nothing to
        // ask here — it defers whole.
        if (!columns.length) continue;
        visible.push({ ...field, fields: columns });
        continue;
      }
      visible.push(field);
    }
    return { fields: visible, imageCount: images };
  }, [template.fields]);

  const schema = useMemo(() => buildContentSchema(fields), [fields]);
  const steps = useMemo(
    () => groupContentFields(fields, template.layout),
    [fields, template.layout],
  );

  const [stepIndex, setStepIndex] = useState(0);
  const [title, setTitle] = useState(template.title);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<{ message: string; upgrade?: boolean }>();

  const form = useForm<Record<string, unknown>>({
    resolver: zodResolver(schema),
    defaultValues: contentFormDefaults(fields),
  });

  // Restore the draft once, before anything is typed: mount order matters less
  // than the reset racing the visitor, and a draft exists precisely because
  // they typed these values themselves.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    sweepStartDrafts();
    const draft = readStartDraft(template.id);
    if (draft) {
      form.reset(contentFormDefaults(fields, draft.values));
      if (draft.title) setTitle(draft.title);
    }
  }, [fields, form, template.id]);

  // Park the draft as they type — debounced, and unconditionally again on the
  // CTA — so navigating away to register (or by accident) loses nothing.
  const watched = form.watch();
  useEffect(() => {
    if (!restored.current) return;
    const timer = setTimeout(() => {
      saveStartDraft({
        templateId: template.id,
        slug: template.slug ?? "",
        title,
        values: form.getValues(),
      });
    }, 500);
    return () => clearTimeout(timer);
    // `watched` is a fresh object per render while typing; that is the trigger.
  }, [watched, title, form, template.id, template.slug]);

  const create = async () => {
    setCreating(true);
    setError(undefined);
    try {
      const res = await clientSDK().request({
        method: "POST",
        path: "/invitations/from-template",
        json: {
          templateId: template.id,
          title: title.trim() || template.title,
          contentValues: form.getValues(),
        },
        init: { credentials: "include" },
      });
      const body = (await res.json()) as {
        id?: number;
        message?: string;
        errors?: { code?: string; message?: string }[];
      };

      if (res.ok && body.id) {
        clearStartDraft(template.id);
        // The edit page opens on its Content tab — the form they just filled,
        // now with the real asset picker for the deferred photos.
        router.replace(`/invitations/edit/${body.id}`);
        return;
      }

      setError({
        message:
          body.errors?.[0]?.message ??
          body.message ??
          "Something went wrong — your answers are kept, so just try again.",
        upgrade: body.errors?.[0]?.code === "needs_plan",
      });
      setCreating(false);
    } catch {
      setError({
        message: "Something went wrong — your answers are kept, so just try again.",
      });
      setCreating(false);
    }
  };

  /**
   * Auto-create on return from registration. Once, guarded by a ref — a failed
   * attempt falls back to the editable form with the message, and the button
   * becomes the retry.
   */
  const resumed = useRef(false);
  useEffect(() => {
    if (!isAuth || !resume || resumed.current) return;
    resumed.current = true;
    void create();
  }, [isAuth, resume]);

  const submit = async () => {
    // The whole form must hold, not just the last step: Back means an earlier
    // step can be edited into invalidity after its Next was clicked.
    const valid = await form.trigger();
    if (!valid) {
      const broken = steps.findIndex((step) =>
        step.fields.some((field) => form.getFieldState(field.name).invalid),
      );
      if (broken >= 0) setStepIndex(broken);
      return;
    }

    if (isAuth) {
      await create();
      return;
    }

    // Not signed in — this click is the bait's payoff. Park the draft and go
    // make the account; `?resume=1` is what auto-creates on the way back.
    saveStartDraft({
      templateId: template.id,
      slug: template.slug ?? "",
      title,
      values: form.getValues(),
    });
    const to = encodeURIComponent(`/start/${template.slug}?resume=1`);
    router.push(`/register?to=${to}`);
  };

  const next = async () => {
    const names = steps[stepIndex]?.fields.map((field) => field.name) ?? [];
    const valid = await form.trigger(names);
    if (valid) setStepIndex((index) => Math.min(index + 1, steps.length - 1));
  };

  // Resuming paints a quiet "creating" screen rather than a flash of the form
  // they already finished — unless the create failed, which falls through to
  // the form with the error shown.
  if (resume && isAuth && creating) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-center">
        <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
        <p className="text-sm font-medium">Creating your invitation…</p>
        <p className="text-muted-foreground text-xs">
          Copying the design and filling in your details.
        </p>
      </div>
    );
  }

  const step = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;

  return (
    <div className="flex flex-col gap-6">
      <ContentCompletionMeter fields={fields} values={watched} />

      {steps.length > 1 && (
        <ol className="flex flex-wrap gap-1.5" aria-label="Steps">
          {steps.map((s, index) => (
            <li key={s.name}>
              <button
                type="button"
                onClick={() => setStepIndex(index)}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs",
                  index === stepIndex
                    ? "border-primary bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {s.name}
              </button>
            </li>
          ))}
        </ol>
      )}

      {step && (
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-semibold">{step.name}</h2>
            {step.description && (
              <p className="text-muted-foreground text-sm">{step.description}</p>
            )}
          </div>

          <ContentGroupFields
            fields={step.fields}
            renderField={(field) => (
              <LeanField field={field} control={form.control} />
            )}
          />
        </div>
      )}

      {isLast && imageCount > 0 && (
        <div className="text-muted-foreground flex items-start gap-2 rounded-md border border-dashed p-3 text-sm">
          <ImageIcon className="mt-0.5 size-4 shrink-0" />
          <p>
            This design also has {imageCount === 1 ? "a photo" : "photos"} to
            add — you can upload {imageCount === 1 ? "it" : "them"} right after
            creating your account.
          </p>
        </div>
      )}

      {isLast && (
        <Field>
          <FieldLabel htmlFor="start-title">Invitation name</FieldLabel>
          <Input
            id="start-title"
            value={title}
            maxLength={200}
            onChange={(event) => setTitle(event.target.value)}
          />
          <FieldDescription>
            Just for your own list — guests never see it.
          </FieldDescription>
        </Field>
      )}

      {error && (
        <div className="border-destructive/50 text-destructive rounded-md border p-3 text-sm">
          <p>{error.message}</p>
          {error.upgrade && (
            <Button asChild size="sm" variant="outline" className="mt-2">
              <Link href="/billing/upgrade">See plans</Link>
            </Button>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          disabled={stepIndex === 0}
          onClick={() => setStepIndex((index) => Math.max(index - 1, 0))}
        >
          <ArrowLeftIcon className="size-4" /> Back
        </Button>

        {isLast ? (
          <Button type="button" disabled={creating} onClick={submit}>
            {creating ? (
              <>
                <Loader2Icon className="size-4 animate-spin" /> Creating…
              </>
            ) : (
              <>
                <SparklesIcon className="size-4" /> Create my invitation
              </>
            )}
          </Button>
        ) : (
          <Button type="button" onClick={next}>
            Next <ArrowRightIcon className="size-4" />
          </Button>
        )}
      </div>

      {!isAuth && (
        <p className="text-muted-foreground text-center text-xs">
          You&apos;ll be asked to create a free account when you&apos;re done —
          everything you typed comes with you.
        </p>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------------- */
/* Lean inputs — plain widgets, no Refine, no asset library.                  */
/* ------------------------------------------------------------------------- */

const LeanField: FC<{
  field: ContentFieldDef;
  control: Control<Record<string, unknown>>;
}> = ({ field, control }) => {
  if (field.control === "repeater") {
    return <LeanRepeater field={field} control={control} />;
  }

  return (
    <Controller
      name={field.name}
      control={control}
      render={({ field: rhf, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={`start-${field.name}`}>
            {field.label}
            {field.required && <span className="text-destructive"> *</span>}
          </FieldLabel>
          <LeanScalarInput
            id={`start-${field.name}`}
            field={field}
            value={rhf.value}
            onChange={rhf.onChange}
            onBlur={rhf.onBlur}
          />
          {fieldState.invalid && fieldState.error ? (
            <FieldError errors={[fieldState.error]} />
          ) : field.helpText ? (
            <FieldDescription>{field.helpText}</FieldDescription>
          ) : null}
        </Field>
      )}
    />
  );
};

const LeanScalarInput: FC<{
  id: string;
  field: Pick<
    ContentFieldDef,
    "control" | "label" | "placeholder" | "options" | "required"
  >;
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur?: () => void;
}> = ({ id, field, value, onChange, onBlur }) => {
  switch (field.control) {
    case "textarea":
      return (
        <Textarea
          id={id}
          rows={3}
          placeholder={field.placeholder}
          value={String(value ?? "")}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
      );
    case "number":
      return (
        <Input
          id={id}
          type="number"
          placeholder={field.placeholder}
          value={value === "" || value === undefined ? "" : String(value)}
          // The schema types a number field as `number | ""` — an empty box is
          // "no answer", never NaN.
          onChange={(event) =>
            onChange(
              event.target.value === "" ? "" : Number(event.target.value),
            )
          }
          onBlur={onBlur}
        />
      );
    case "boolean":
      return (
        <Switch id={id} checked={!!value} onCheckedChange={onChange} />
      );
    case "select":
      return (
        <Select
          value={String(value ?? "")}
          onValueChange={(next) => onChange(next)}
        >
          <SelectTrigger id={id}>
            <SelectValue placeholder={field.placeholder ?? "Choose…"} />
          </SelectTrigger>
          <SelectContent>
            {(field.options ?? []).map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    case "date":
    case "datetime":
    case "color":
    case "url":
    default:
      return (
        <Input
          id={id}
          type={
            field.control === "date"
              ? "date"
              : field.control === "datetime"
                ? "datetime-local"
                : field.control === "color"
                  ? "color"
                  : field.control === "url"
                    ? "url"
                    : "text"
          }
          placeholder={field.placeholder}
          value={String(value ?? "")}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
      );
  }
};

/**
 * The wizard's repeater: add/remove rows of scalar columns. Reorder is
 * deliberately absent — this is a first draft of the content, and the Content
 * tab's full repeater (with its asset picker) is minutes away.
 */
const LeanRepeater: FC<{
  field: ContentFieldDef;
  control: Control<Record<string, unknown>>;
}> = ({ field, control }) => {
  // Same cast the panel's repeater makes: `useFieldArray` types `name` against
  // the array-valued paths of the form type, and a runtime-shaped
  // `Record<string, unknown>` has none it can prove.
  const rows = useFieldArray({ control, name: field.name as never });
  const itemLabel = field.itemLabel ?? "item";
  const columns = field.fields ?? [];
  const atMax =
    field.maxItems !== undefined && rows.fields.length >= field.maxItems;

  return (
    <Field>
      <FieldLabel>
        {field.label}
        {field.required && <span className="text-destructive"> *</span>}
      </FieldLabel>
      <div className="flex flex-col gap-2">
        {rows.fields.map((row, index) => (
          <div key={row.id} className="rounded-md border p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-muted-foreground text-xs font-medium">
                {itemLabel} {index + 1}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => rows.remove(index)}
                aria-label={`Remove ${itemLabel} ${index + 1}`}
              >
                <XIcon className="size-4" />
              </Button>
            </div>
            <div className="flex flex-col gap-3">
              {columns.map((sub) => (
                <LeanRepeaterCell
                  key={sub.name}
                  control={control}
                  name={`${field.name}.${index}.${sub.name}`}
                  sub={sub}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        disabled={atMax}
        onClick={() =>
          rows.append(
            repeaterRowDefaults({ ...field, fields: columns }) as Record<
              string,
              unknown
            >,
          )
        }
      >
        <PlusIcon className="size-4" /> Add {itemLabel.toLowerCase()}
      </Button>
      {field.helpText && <FieldDescription>{field.helpText}</FieldDescription>}
    </Field>
  );
};

const LeanRepeaterCell: FC<{
  control: Control<Record<string, unknown>>;
  name: string;
  sub: ContentSubFieldDef;
}> = ({ control, name, sub }) => (
  <Controller
    name={name}
    control={control}
    render={({ field: rhf, fieldState }) => (
      <Field data-invalid={fieldState.invalid}>
        <FieldLabel htmlFor={`start-${name}`} className="text-xs">
          {sub.label}
          {sub.required && <span className="text-destructive"> *</span>}
        </FieldLabel>
        <LeanScalarInput
          id={`start-${name}`}
          field={sub}
          value={rhf.value}
          onChange={rhf.onChange}
          onBlur={rhf.onBlur}
        />
        {fieldState.invalid && fieldState.error && (
          <FieldError errors={[fieldState.error]} />
        )}
      </Field>
    )}
  />
);
