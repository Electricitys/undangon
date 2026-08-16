"use client";

import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import { useApiUrl, type BaseRecord, type HttpError } from "@refinedev/core";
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
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/ui/tabs";
import { useMemo, useState } from "react";
import {
  Invitation,
  Media,
  Team,
  Template,
  User,
} from "@/components/providers/payload-types";
import { CopyIcon, PencilIcon } from "lucide-react";
import { toast } from "sonner";
import { FormInput } from "@/components/pages/panel/form-input";
import { InvitationContentForm } from "@/components/pages/panel/invitation-content-form";
import { GuestsPanel } from "@/components/pages/panel/guests/guests-panel";
import { WishesPanel } from "@/components/pages/panel/wishes/wishes-panel";
import { DeleteButton } from "@/components/refine-ui/buttons/delete";
import { PublishCard } from "@/components/pages/panel/publish-card";
import { RecordMetaCard } from "@/components/pages/panel/record-meta-card";
import { StickySaveBar } from "@/components/pages/panel/sticky-save-bar";
import { getInvitationStatus } from "@/components/pages/panel/record-status";
import { useUnsavedChangesGuard } from "@/components/pages/panel/use-unsaved-changes-guard";
import { CoverImageField } from "@/components/pages/panel/cover-image-field";
import { PreviewButton } from "./preview-button";
import { GoToButton } from "./goto-button";

const invitationSchema = z.object({
  title: z.string().min(1, "Give your invitation a title."),
  description: z.string().optional(),
  slug: z.string().readonly(),
  tags: z.array(z.string()),
  /**
   * The `coverAsset` relationship, held as the id the column stores. Named apart
   * from `coverAsset` because the record keeps the *populated* upload under that
   * key for the sidebar preview, and a same-named form field would be seeded
   * with a whole `Media` where a number belongs.
   */
  coverAssetId: z.number().nullable(),
});

type InvitationFormData = z.infer<typeof invitationSchema>;

const EMPTY_FORM: InvitationFormData = {
  title: "",
  slug: "",
  description: "",
  tags: [],
  coverAssetId: null,
};

/**
 * Fills the nullable columns the form treats as required-with-a-default, once,
 * at the edge of the query — `useForm` seeds registered fields straight from the
 * record, and a null `description` reaching a `<Textarea>` is an uncontrolled
 * input. Everything else passes through: the tabs and sidebar still read `data`,
 * `contentValues`, `template` and `guestMessages` off the same object.
 */
const normalizeInvitation = (record: BaseRecord) => ({
  ...record,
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

const toFormValues = (record?: BaseRecord): InvitationFormData =>
  record
    ? {
        title: record.title,
        slug: record.slug,
        description: record.description,
        tags: record.tags,
        coverAssetId: record.coverAssetId ?? null,
      }
    : EMPTY_FORM;

export default function InvitationEditPage() {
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
  } = useForm<BaseRecord, HttpError, InvitationFormData>({
    resolver: zodResolver(invitationSchema),
    defaultValues: EMPTY_FORM,
    refineCoreProps: {
      // Was `"show"`, which is not a registered route for this resource — the
      // redirect silently did nothing. Staying put is what we want anyway.
      redirect: false,
      resource: "invitations",
      action: "edit",
      id: id as string,
      meta: {
        select: {
          coverAsset: true,
          thumbnailAsset: true,
          title: true,
          description: true,
          slug: true,
          tags: true,
          owner: true,
          team: true,
          template: true,
          // `data` carries the designer's content-field definitions (they live on
          // the reserved `content` data source's schema) and the publish flag
          // (`data.state`), and `contentValues` the customer's answers. `data` is
          // the project JSON, so this is not a cheap field to select — but it is
          // the only source of the field list.
          data: true,
          contentValues: true,
          // The Guests tab needs both: `guestMessages` is the saved WhatsApp
          // template, `checkinCode` the usher link (null until one is minted).
          guestMessages: true,
          checkinCode: true,
          // The Wishes tab's off switch. The form does a *projected* read, so a
          // field the tab needs but does not ask for here simply arrives undefined.
          wishesClosed: true,
        },
        depth: 1,
      },
      queryOptions: {
        select: (response) => ({
          ...response,
          data: normalizeInvitation(response.data),
        }),
      },
    },
  });

  const record = query?.data?.data as unknown as Invitation | undefined;
  const status = getInvitationStatus(record);
  const sourceTemplate = record?.template as Template | null | undefined;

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

  const handleSubmit = (values: InvitationFormData) => {
    // `onFinish` is typed to the *form's* shape, and one field does not share a
    // name with its column: the form holds `coverAssetId`, the document holds
    // `coverAsset`. The cast is the width of that one rename.
    onFinish({
      title: values.title,
      slug: values.slug,
      description: values.description,
      tags: values.tags,
      // `null` clears the relationship, dropping back to the canvas snapshot.
      coverAsset: values.coverAssetId,
    } as unknown as InvitationFormData);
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
          <GoToButton key={"goto-button"} redirectTo={`/i/${record?.slug}`} />,
          <PreviewButton
            key={"preview-button"}
            redirectTo={`/i/${record?.slug}/preview`}
          />,
        ]}
      />
      <LoadingOverlay loading={formLoading || isPending}>
        <div className="grid grid-cols-1 gap-6 px-12 pb-12 lg:grid-cols-[minmax(0,1fr)_20rem]">
          {/* Content first: filling it in is the customer's actual job, and the
              editor is the advanced path. */}
          <Tabs defaultValue="content">
            <TabsList>
              <TabsTrigger value="content">Content</TabsTrigger>
              <TabsTrigger value="guests">Guests</TabsTrigger>
              <TabsTrigger value="wishes">Wishes</TabsTrigger>
              <TabsTrigger value="details">Details</TabsTrigger>
            </TabsList>

            <TabsContent value="content" className="pt-4">
              {record && (
                <InvitationContentForm
                  invitationId={id as string}
                  data={record.data}
                  contentValues={
                    record.contentValues as Record<string, unknown> | null
                  }
                  onSaved={() => query?.refetch()}
                />
              )}
            </TabsContent>

            <TabsContent value="guests" className="pt-4">
              {record && (
                <GuestsPanel
                  invitationId={id as string}
                  teamId={
                    typeof record.team === "object"
                      ? (record.team as Team | null)?.id
                      : (record.team as number | null)
                  }
                  slug={record.slug}
                  title={record.title}
                  projectData={record.data}
                  contentValues={
                    record.contentValues as Record<string, unknown> | null
                  }
                  savedTemplate={record.guestMessages?.[0]?.body}
                  checkinCode={record.checkinCode}
                  onInvitationChanged={() => query?.refetch()}
                />
              )}
            </TabsContent>

            <TabsContent value="wishes" className="pt-4">
              {record && (
                <WishesPanel
                  invitationId={id as string}
                  wishesClosed={record.wishesClosed}
                  onInvitationChanged={() => query?.refetch()}
                />
              )}
            </TabsContent>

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
                    placeholder="Enter your invitation title"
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
                    placeholder="Enter your invitation description"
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
                  alt={record?.title || "Invitation preview"}
                  origin={serverOrigin}
                  ratio={1}
                  emptyHint="Save the invitation from the editor to get a snapshot, or choose a cover."
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!record?.slug}
                    onClick={() =>
                      router.push(`/invitations/editor/${record?.slug}`)
                    }
                  >
                    <PencilIcon />
                    Open in editor
                  </Button>
                </CoverImageField>
                <p className="text-muted-foreground text-xs">
                  Also used as the link preview when the invitation is shared.
                </p>
              </CardContent>
            </Card>

            <PublishCard
              status={status}
              label="Invitation"
              publishUrl={`/invitations/publish/${id}`}
              publicPath={`/i/${record?.slug ?? ""}`}
              previewPath={`/i/${record?.slug ?? ""}/preview`}
              onChanged={() => query?.refetch()}
            />

            <RecordMetaCard
              owner={record?.owner as User | null}
              team={record?.team as Team | null}
              createdAt={record?.createdAt}
              updatedAt={record?.updatedAt}
              sourceTemplate={
                sourceTemplate && typeof sourceTemplate === "object"
                  ? { id: sourceTemplate.id, title: sourceTemplate.title }
                  : null
              }
            />

            <Card>
              <CardHeader>
                <CardTitle className="text-destructive">Danger zone</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <p className="text-xs text-muted-foreground">
                  Deleting an invitation removes its design and its published
                  link. This cannot be undone.
                </p>
                <DeleteButton redirectTo="/invitations" className="w-full" />
              </CardContent>
            </Card>
          </aside>
        </div>
      </LoadingOverlay>
    </EditView>
  );
}
