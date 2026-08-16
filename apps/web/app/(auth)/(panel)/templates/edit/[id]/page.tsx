"use client";

import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import {
  useApiUrl,
  useCustom,
  type BaseRecord,
  type HttpError,
} from "@refinedev/core";
import { useForm } from "@refinedev/react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form } from "@repo/ui/components/ui/form";
import * as z from "zod";
import { Button } from "@repo/ui/components/ui/button";
import { useParams, useRouter } from "next/navigation";
import {
  EditView,
  EditViewHeader,
} from "@/components/refine-ui/views/edit-view";
import { Badge } from "@repo/ui/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { Separator } from "@repo/ui/components/ui/separator";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/ui/tabs";
import { useMemo, useState } from "react";
import {
  Media,
  Team,
  Template,
  User,
} from "@/components/providers/payload-types";
import { CopyIcon, PencilIcon } from "lucide-react";
import { toast } from "sonner";
import { readContentFields } from "@repo/editor/content-fields";
import { FormInput } from "@/components/pages/panel/form-input";
import {
  TEMPLATE_CATEGORY_OPTIONS,
  TEMPLATE_VISIBILITY_HELP,
  TEMPLATE_VISIBILITY_OPTIONS,
} from "@/components/constants";
import { DeleteButton } from "@/components/refine-ui/buttons/delete";
import { PublishCard } from "@/components/pages/panel/publish-card";
import {
  MarketplaceListingCard,
  type MarketplaceListingTerms,
} from "@/components/pages/panel/marketplace-listing-card";
import type { EntitlementsResponse } from "@/components/pages/panel/billing/types";
import { RecordMetaCard } from "@/components/pages/panel/record-meta-card";
import { StickySaveBar } from "@/components/pages/panel/sticky-save-bar";
import { getTemplateStatus } from "@/components/pages/panel/record-status";
import { useUnsavedChangesGuard } from "@/components/pages/panel/use-unsaved-changes-guard";
import { CoverImageField } from "@/components/pages/panel/cover-image-field";
import { PreviewButton } from "./preview-button";
import { GoToButton } from "./goto-button";

const templateSchema = z.object({
  title: z.string().min(1, "Give your template a title."),
  category: z.string().min(1, "Pick the kind of event this is for."),
  visibility: z.enum(["private", "public", "unlisted"]),
  description: z.string().optional(),
  slug: z.string().readonly(),
  tags: z.array(z.string()),
  /**
   * The `coverAsset` relationship, held as the id the column stores.
   *
   * Named apart from `coverAsset` on purpose: the record keeps the *populated*
   * upload under that key so the sidebar can draw the picture, and a form field
   * of the same name would be seeded with a whole `Media` where a number belongs.
   */
  coverAssetId: z.number().nullable(),
});

type TemplateFormData = z.infer<typeof templateSchema>;

const EMPTY_FORM: TemplateFormData = {
  title: "",
  category: "other",
  visibility: "private",
  slug: "",
  description: "",
  tags: [],
  coverAssetId: null,
};

/**
 * Fills the nullable columns the form treats as required-with-a-default, once,
 * at the edge of the query. `useForm` seeds registered fields straight from the
 * record, so normalising here is what stops a null `description` reaching a
 * `<Textarea>` — and it means the defaulting rule lives in exactly one place.
 * Everything else passes through: the sidebar still reads `data`, `listing`,
 * `owner` and `team` off the same object.
 */
const normalizeTemplate = (record: BaseRecord) => ({
  ...record,
  category: record.category || "other",
  visibility: record.visibility || "private",
  slug: record.slug || "",
  description: record.description || "",
  tags: record.tags || [],
  // Flattened beside the untouched `coverAsset`, which stays populated for the
  // sidebar's preview. Depth-1 gives an object; a lower depth gives a bare id.
  coverAssetId:
    (typeof record.coverAsset === "object"
      ? (record.coverAsset?.id as number | undefined)
      : (record.coverAsset as number | undefined)) ?? null,
});

const toFormValues = (record?: BaseRecord): TemplateFormData =>
  record
    ? {
        title: record.title,
        category: record.category,
        visibility: record.visibility,
        slug: record.slug,
        description: record.description,
        tags: record.tags,
        coverAssetId: record.coverAssetId ?? null,
      }
    : EMPTY_FORM;

export default function TemplateEditPage() {
  const router = useRouter();
  const { id } = useParams();
  const apiUrl = useApiUrl();

  // One hook, not two: `useForm` owns both the record query and the field state,
  // and seeds the registered fields as soon as the query resolves. That is what
  // replaced the `form.reset(storedValues)` effect this page used to need.
  const {
    refineCore: {
      onFinish,
      formLoading,
      mutation: { isPending },
      query,
    },
    ...form
  } = useForm<BaseRecord, HttpError, TemplateFormData>({
    resolver: zodResolver(templateSchema),
    defaultValues: EMPTY_FORM,
    refineCoreProps: {
      // Saving keeps you on the page: this is a workspace now, not a one-shot
      // form, and bouncing to the list after every edit made the publish card and
      // the content-field list unreachable without navigating back.
      redirect: false,
      resource: "templates",
      action: "edit",
      id: id as string,
      meta: {
        select: {
          title: true,
          category: true,
          visibility: true,
          coverAsset: true,
          thumbnailAsset: true,
          description: true,
          slug: true,
          tags: true,
          owner: true,
          team: true,
          listing: true,
          // The designer's content-field definitions live on the reserved
          // `content` data source's schema, inside the project JSON. Not a cheap
          // select, but the only source of the field list.
          data: true,
        },
        depth: 1,
      },
      queryOptions: {
        select: (response) => ({
          ...response,
          data: normalizeTemplate(response.data),
        }),
      },
    },
  });

  const record = query?.data?.data as unknown as Template | undefined;

  // Whether this space is allowed to sell at all, read from the plan of the team
  // that owns the template — not the active space, which may be a different one.
  const ownerTeamId =
    typeof record?.team === "object" ? record.team?.id : (record?.team ?? null);

  const { result: entitlementsResult } = useCustom<EntitlementsResponse>({
    url: `/teams/${ownerTeamId}/entitlements`,
    method: "get",
    queryOptions: { enabled: ownerTeamId != null },
  });

  const canSell = Boolean(
    entitlementsResult?.data?.entitlements?.canSellTemplates,
  );
  const status = getTemplateStatus(record);
  const contentFields = useMemo(
    () => readContentFields(record?.data),
    [record?.data],
  );

  const serverOrigin = useMemo(() => new URL(apiUrl).origin, [apiUrl]);

  // The picked image is held locally so the preview updates on click; the id
  // that actually gets saved lives in the form, which is what makes choosing a
  // cover mark the page dirty and light up the save bar.
  const [pickedCover, setPickedCover] = useState<Media | null>(null);
  const coverAssetId = form.watch("coverAssetId");
  const coverDoc =
    coverAssetId == null
      ? null
      : pickedCover?.id === coverAssetId
        ? pickedCover
        : ((record?.coverAsset ?? coverAssetId) as Media | number);

  useUnsavedChangesGuard(form.formState.isDirty);

  const handleSubmit = (values: TemplateFormData) => {
    // `onFinish` is typed to the *form's* shape, and one field does not share a
    // name with its column: the form holds `coverAssetId`, the document holds
    // `coverAsset`. The cast is the width of that one rename.
    onFinish({
      title: values.title,
      category: values.category,
      visibility: values.visibility,
      slug: values.slug,
      description: values.description,
      tags: values.tags,
      // `null` clears the relationship, dropping back to the canvas snapshot.
      coverAsset: values.coverAssetId,
    } as unknown as TemplateFormData);
    // `onFinish` resolves after the mutation, but the query refetch that follows
    // re-seeds the form; resetting to the submitted values now clears the dirty
    // flag immediately so the save bar doesn't linger over a saved form.
    form.reset(values);
  };

  const copySlug = async () => {
    try {
      await navigator.clipboard.writeText(form.getValues("slug"));
      toast.success("Slug copied", { richColors: true });
    } catch {
      toast.error("Could not copy the slug", { richColors: true });
    }
  };

  return (
    <EditView>
      <EditViewHeader
        title={record?.title}
        actionsSlot={[
          <GoToButton key={"goto-button"} redirectTo={`/t/${record?.slug}`} />,
          <PreviewButton
            key={"preview-button"}
            redirectTo={`/t/${record?.slug}/preview`}
          />,
        ]}
      />
      <LoadingOverlay loading={formLoading || isPending}>
        <div className="grid grid-cols-1 gap-6 px-12 pb-12 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <Tabs defaultValue="details">
            <TabsList>
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="content-fields">
                Content fields
                {contentFields.length > 0 && (
                  <Badge variant="secondary">{contentFields.length}</Badge>
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="details" className="pt-4">
              <Form {...form}>
                <form
                  onSubmit={form.handleSubmit(handleSubmit)}
                  className="flex flex-col gap-5"
                >
                  <FormInput
                    control={form.control}
                    type="input"
                    name="title"
                    label="Title"
                    required
                    className="w-full max-w-xl"
                    placeholder="Enter your template title"
                  />
                  <FormInput
                    control={form.control}
                    type="select"
                    name="category"
                    label="Category"
                    required
                    className="w-full max-w-xl"
                    options={TEMPLATE_CATEGORY_OPTIONS}
                    helperText="Where customers will find this template in the catalog."
                  />
                  <FormInput
                    control={form.control}
                    type="select"
                    name="visibility"
                    label="Visibility"
                    className="w-full max-w-xl"
                    options={TEMPLATE_VISIBILITY_OPTIONS}
                    helperText={
                      TEMPLATE_VISIBILITY_HELP[form.watch("visibility")] ??
                      "Who can reach this template."
                    }
                  />
                  <div className="flex w-full max-w-xl items-end gap-2">
                    <FormInput
                      control={form.control}
                      type="input"
                      name="slug"
                      label="Slug"
                      className="w-full"
                      helperText="Part of the public link. Fixed once created."
                      readOnly
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={copySlug}
                    >
                      <CopyIcon />
                    </Button>
                  </div>
                  <FormInput
                    control={form.control}
                    type="textarea"
                    name="description"
                    label="Description"
                    className="w-full max-w-xl"
                    placeholder="Enter your template description"
                  />
                  <FormInput
                    control={form.control}
                    type="tags"
                    name="tags"
                    label="Tags"
                    className="w-full max-w-xl"
                    source={{
                      resource: "tags",
                      optionLabel: "name",
                      optionValue: "slug",
                      meta: { select: { slug: true, name: true, id: true } },
                    }}
                  />

                  <StickySaveBar
                    dirty={form.formState.isDirty}
                    saving={isPending}
                    onDiscard={() => form.reset(toFormValues(record))}
                  />
                </form>
              </Form>
            </TabsContent>

            <TabsContent value="content-fields" className="pt-4">
              {/* Read-only on purpose: fields are authored in the editor's
                  Content Fields panel, where a designer can bind them to the
                  canvas at the same time. This is the designer's view of the
                  form their customers will be handed. */}
              {contentFields.length === 0 ? (
                <Empty className="py-12">
                  <EmptyHeader>
                    <EmptyTitle>No content fields yet</EmptyTitle>
                    <EmptyDescription>
                      Declare the details a customer must supply — names,
                      photos, the date — in the editor&apos;s Content Fields
                      panel. They become a plain form on every invitation made
                      from this template.
                    </EmptyDescription>
                  </EmptyHeader>
                  <Button
                    onClick={() =>
                      router.push(`/templates/editor/${record?.slug}`)
                    }
                  >
                    <PencilIcon />
                    Open the editor
                  </Button>
                </Empty>
              ) : (
                <div className="flex max-w-2xl flex-col gap-4">
                  <p className="text-sm text-muted-foreground">
                    Customers filling in an invitation from this template will
                    see these {contentFields.length} field
                    {contentFields.length === 1 ? "" : "s"}. Edit them in the
                    editor&apos;s Content Fields panel.
                  </p>
                  <Separator />
                  {contentFields.map((field) => (
                    <div
                      key={field.name}
                      className="flex items-start justify-between gap-4 rounded-lg border px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          {field.label}
                          {field.required && (
                            <span className="text-destructive"> *</span>
                          )}
                        </p>
                        <p className="truncate font-mono text-xs text-muted-foreground">
                          content.values.{field.name}
                        </p>
                        {field.helpText && (
                          <p className="pt-1 text-xs text-muted-foreground">
                            {field.helpText}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {field.group && (
                          <Badge variant="outline">{field.group}</Badge>
                        )}
                        <Badge variant="secondary">{field.control}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>

          <aside className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Preview</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <CoverImageField
                  cover={coverDoc}
                  thumbnail={record?.thumbnailAsset}
                  onChange={(media) => {
                    setPickedCover(media);
                    form.setValue("coverAssetId", media?.id ?? null, {
                      shouldDirty: true,
                    });
                  }}
                  alt={record?.title || "Template preview"}
                  origin={serverOrigin}
                  ratio={1}
                  emptyHint="Save the template from the editor to get a snapshot, or choose a cover."
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!record?.slug}
                    onClick={() =>
                      router.push(`/templates/editor/${record?.slug}`)
                    }
                  >
                    <PencilIcon />
                    Open in editor
                  </Button>
                </CoverImageField>
              </CardContent>
            </Card>

            <PublishCard
              status={status}
              label="Template"
              publishUrl={`/templates/publish/${id}`}
              publicPath={`/t/${record?.slug ?? ""}`}
              previewPath={`/t/${record?.slug ?? ""}/preview`}
              publishWarning="Publishing lists this template in the customer catalog, where anyone can start an invitation from it. Use Unlisted instead if you only want to share a link."
              onChanged={() => query?.refetch()}
            >
              {/* The select is how the third state is reached — the Publish
                  button is binary and deliberately preserves Unlisted. */}
              <p className="text-xs text-muted-foreground">
                Need a link-only template? Set Visibility to{" "}
                <span className="font-medium">Unlisted</span> on the Details
                tab.
              </p>
            </PublishCard>

            <MarketplaceListingCard
              itemId={id as string}
              resource="templates"
              noun="template"
              listing={record?.listing as MarketplaceListingTerms | null}
              isPublic={record?.visibility === "public"}
              // Resolved from the team's plan; the endpoint is the authority, this
              // only explains the disabled button before a round trip.
              canSell={canSell}
              onChanged={() => query?.refetch()}
            />

            <RecordMetaCard
              owner={record?.owner as User | null}
              team={record?.team as Team | null}
              createdAt={record?.createdAt}
              updatedAt={record?.updatedAt}
            />

            <Card>
              <CardHeader>
                <CardTitle className="text-destructive">Danger zone</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <p className="text-xs text-muted-foreground">
                  Deleting a template does not affect invitations already made
                  from it — their design was copied, not linked.
                </p>
                <DeleteButton redirectTo="/templates" className="w-full" />
              </CardContent>
            </Card>
          </aside>
        </div>
      </LoadingOverlay>
    </EditView>
  );
}
