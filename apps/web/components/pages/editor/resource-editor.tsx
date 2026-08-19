"use client";

import { FC, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import { Plugin } from "@repo/editor";
import {
  withoutCollectionArtifacts,
  withoutContentValues,
} from "@repo/editor/content-fields";
import { withoutGuestValues } from "@repo/editor/guest-fields";
import { withoutRepeatCounts } from "@repo/editor/data-sources/repeat-counts";
import { ProjectData } from "@repo/editor/components/Editor/provider";
import {
  emptyFragment,
  serializeBlock,
  type BlockFragment,
} from "@repo/editor/blocks";
import { EditorSaveResult, UserEditor } from "@/components/pages/editor/editor";
import {
  UNDANGON_BLOCK_EDITOR_PLUGINS,
  UNDANGON_INVITATION_EDITOR_PLUGINS,
  templateEditorPlugins,
} from "@/components/pages/editor/editor-config";
import { BlockHostContext } from "@/components/pages/editor/plugins/block-library/context";
import type { BlockHost } from "@/components/pages/editor/plugins/block-library/types";

export type EditorResource = "invitations" | "templates" | "blocks";

/** Minimal shape `Invitation`, `Template` and `Block` all satisfy. */
export type EditorRecord = {
  id: string | number;
  title: string;
  slug?: string | null;
  data?: unknown;
  /** Templates and blocks: the authority on whether the record is published. */
  visibility?: string | null;
  /** Invitations only: the customer's content-field answers. */
  contentValues?: unknown;
  /** Blocks only: the stored fragment. */
  content?: unknown;
  /** Templates only: which category's default content fields the panel offers. */
  category?: string | null;
};

type ResourceEditorConfig = {
  /** PATCH endpoint for the record. */
  updateUrl: (id: string | number) => string;
  /** Flips the publish flag server-side, without round-tripping the project. */
  publishUrl: (id: string | number) => string;
  /**
   * Where the top bar's state badge comes from. Templates keep their publish
   * flag in the `visibility` column rather than in the project JSON, so their
   * stored `data.state` is decoration and must not be trusted.
   */
  initialState?: (record: EditorRecord) => ProjectData["state"];
  /**
   * Public preview route for the record's slug. Absent for blocks, which have
   * no page of their own — a block is a section, and the thing worth previewing
   * is whatever it was dropped into.
   */
  previewPath?: (slug: string) => string;
  /** Where the editor returns to on exit. */
  exitPath: (id: string | number) => string;
  /** Human label used in toasts, e.g. "invitation". */
  label: string;
  /**
   * Plugin set for this resource — the designer/customer split in the editor.
   *
   * A function of the record rather than a constant because the template editor's
   * Content Fields panel needs the template's category, to offer that category's
   * admin-managed default fields. Memoised at the call site so the array identity
   * only changes when the category does.
   */
  plugins: (record: EditorRecord) => Plugin[];
  /**
   * Whether the customer's content answers are merged **into** the canvas — i.e.
   * whether this resource has a `contentValues` column at all.
   *
   * Read-path only. Stripping on write is now unconditional, because for a
   * template it normalises the reserved record to the schema defaults rather than
   * leaving a copy nothing reads.
   */
  mergesContentValues?: boolean;
  /**
   * Blocks only. The record stores a **fragment**, not a project, so the editor
   * has to be seeded from one and saved back into one — which is why this pair
   * exists rather than the resource simply reading and writing `data`.
   */
  toProjectData?: (record: EditorRecord) => Partial<ProjectData>;
  fromEditor?: (result: EditorSaveResult, record: EditorRecord) => BlockFragment;
  /** The key the fragment or project is PATCHed under. */
  payloadKey?: "data" | "content";
  /** Identifies this canvas to the block library, for the usage ledger. */
  host?: (record: EditorRecord) => BlockHost;
};

/**
 * The one page of a block editor: a wrapper holding the block, and nothing else.
 *
 * A block has no page manager and no second artboard — it is a section, and
 * offering "add a page" inside one would produce something that cannot be
 * inserted anywhere. Styles and fonts ride along so the section looks in the
 * block editor exactly as it will on a customer's invitation.
 */
const blockProjectData = (record: EditorRecord): Partial<ProjectData> => {
  const fragment = (record.content as BlockFragment | null) ?? emptyFragment();
  return {
    pages: [{ name: "Block", component: fragment.components ?? [] }],
    styles: fragment.styles ?? [],
    fontFamilies: fragment.fontFamilies ?? [],
    dataSources: [],
  };
};

const CONFIGS: Record<EditorResource, ResourceEditorConfig> = {
  invitations: {
    updateUrl: (id) => `/invitations/update-invitation/${id}`,
    publishUrl: (id) => `/invitations/publish/${id}`,
    // `data.state` *is* the invitation's publish flag, so the stored project is
    // the right seed for the badge.
    previewPath: (slug) => `/i/${slug}/preview`,
    exitPath: (id) => `/invitations/edit/${id}`,
    label: "invitation",
    plugins: () => UNDANGON_INVITATION_EDITOR_PLUGINS,
    mergesContentValues: true,
    host: (record) => ({ type: "invitation", id: record.id }),
  },
  templates: {
    updateUrl: (id) => `/templates/update-template/${id}`,
    publishUrl: (id) => `/templates/publish/${id}`,
    initialState: (record) =>
      record.visibility && record.visibility !== "private"
        ? "production"
        : "draft",
    previewPath: (slug) => `/t/${slug}/preview`,
    exitPath: (id) => `/templates/edit/${id}`,
    label: "template",
    plugins: (record) => templateEditorPlugins(record.category),
    host: (record) => ({ type: "template", id: record.id }),
  },
  blocks: {
    updateUrl: (id) => `/blocks/update-block/${id}`,
    publishUrl: (id) => `/blocks/publish/${id}`,
    initialState: (record) =>
      record.visibility && record.visibility !== "private" ? "production" : "draft",
    // No `previewPath`: see the note on the config type.
    exitPath: (id) => `/blocks/edit/${id}`,
    label: "block",
    plugins: () => UNDANGON_BLOCK_EDITOR_PLUGINS,
    toProjectData: blockProjectData,
    payloadKey: "content",
    fromEditor: (result, record) => {
      const editor = result.editor;
      const wrapper = editor.Pages.getSelected()?.getMainComponent();
      const root = wrapper?.components().at(0);
      // An empty canvas saves an empty fragment rather than throwing: a designer
      // who deletes everything and hits save meant to empty the block, and
      // `blockSubmissionProblems` is what stops an empty one being listed.
      if (!root) return emptyFragment();
      return serializeBlock(editor, root, {
        namespace: String(record.slug || record.id),
      });
    },
  },
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type ResourceEditorProps = {
  resource: EditorResource;
  record: EditorRecord;
};

/**
 * Single config-driven editor wrapper for invitations and templates. Keyed by a
 * serializable `resource` string so a server component can render it directly
 * (the per-resource config — which holds functions — lives here on the client).
 * Save, publish and exit all persist through one `mutateAsync` path.
 */
export const ResourceEditor: FC<ResourceEditorProps> = ({
  resource,
  record,
}) => {
  const route = useRouter();
  const { mutateAsync } = useCustomMutation();
  const config = CONFIGS[resource];

  const persist = useCallback(
    async (value: EditorSaveResult) => {
      // A block stores a *fragment* — a component subtree plus the rules that
      // target it — not a project, so it never goes down the project path below.
      // Serializing here rather than sending the whole canvas is what keeps a
      // saved block droppable into somebody else's page without dragging that
      // page's stylesheet along.
      if (config.fromEditor) {
        await mutateAsync({
          method: "patch",
          url: config.updateUrl(record.id),
          values: {
            title: value.projectData.title,
            [config.payloadKey ?? "data"]: config.fromEditor(value, record),
            thumbnailAsset: value.previewImage,
          },
        });
        return;
      }

      // `getProjectData()` serializes whatever is loaded, including the merged
      // customer answers. Strip them back to the designer's placeholders so the
      // authoritative copy stays in `contentValues` alone.
      //
      // The sample guest is removed outright, not reset: unlike `content`, whose
      // schema is the designer's authored field list, the `guest` source is
      // platform-owned and re-seeded on every load — persisting it would only
      // bake a copy that goes stale when a field is added to the guests table.
      // Runs for both resources, because the canvas seeds it for both.
      //
      // The collection sweep runs for **both** resources and outside the
      // `mergesContentValues` gate, because it cleans up after the repeater's
      // clones rather than after content values: a designer emptying a
      // repeatable list in a template mints the same `display:none` artifact,
      // and the orphan `#id` clone rules accumulate on every save either way.
      //
      // `withoutContentValues` is **ungated**, like the collection sweep. For an
      // invitation it strips the customer's answers, as it always has. For a
      // template it normalises the reserved record back to the schema defaults —
      // which is what the next load would do anyway (`withContentValues` replaces
      // the records wholesale) and what copy-on-use reads (it takes the schema,
      // never the stored record). Gating it meant a template persisted a record
      // that nothing ever read again: a designer editing those cells in the Data
      // Sources panel watched their work silently discarded. Now the stored record
      // is a pure function of the schema, so there is nothing to diverge.
      // `withoutRepeatCounts` is unconditional too, and for a simpler reason than the
      // other two: that source is a pure constant, so there is never a version of it
      // worth storing. The next load puts it back.
      const data = withoutCollectionArtifacts(
        withoutRepeatCounts(
          withoutGuestValues(withoutContentValues(value.projectData)),
        ),
      );

      await mutateAsync({
        method: "patch",
        url: config.updateUrl(record.id),
        values: {
          assets: [],
          title: value.projectData.title,
          data,
          thumbnailAsset: value.previewImage,
        },
      });
    },
    [config, record, mutateAsync],
  );

  /**
   * Publish state is never a field on the save payload. Both resources keep it
   * behind a dedicated endpoint so a plain Save — from here, or from the edit
   * page, or from a second tab — can never take a page live or offline.
   */
  const publish = useCallback(
    async (published: boolean) => {
      await mutateAsync({
        method: "patch",
        url: config.publishUrl(record.id),
        values: { published },
      });
    },
    [config, record.id, mutateAsync],
  );

  /**
   * Stable across the editor's lifetime unless the category changes. The array is
   * handed to GrapesJS, so a fresh identity on every render would churn the
   * plugin set on a surface where that is expensive.
   */
  const plugins = useMemo(
    () => config.plugins(record),
    [config, record],
  );

  const editor = (
    <UserEditor
      title={record.title}
      projectData={
        {
          ...((config.toProjectData
            ? config.toProjectData(record)
            : (record.data as ProjectData)) as ProjectData),
          ...(config.initialState && { state: config.initialState(record) }),
        } as ProjectData
      }
      plugins={plugins}
      contentValues={
        config.mergesContentValues
          ? (record.contentValues as Record<string, unknown> | null)
          : null
      }
      onSave={async (value) => {
        try {
          await persist(value);
        } catch (err) {
          // Some save failures are a designer's to fix, not a network blip:
          // `serializeBlock` refuses a fragment it cannot represent honestly
          // (an HTML-string subtree, a repeatable list), and its message names
          // what to do. Surface it verbatim rather than "please try again",
          // which would send them round the same loop.
          toast.error(`Could not save ${config.label}`, {
            richColors: true,
            description:
              err instanceof Error ? err.message : "Please try again.",
          });
          throw err;
        }
        toast.success(`Successfully saved ${config.label}`, {
          richColors: true,
          description: `${capitalize(config.label)} "${record.slug}" has been saved successfully.`,
        });
      }}
      onPublish={async (value) => {
        const published = value.projectData.state === "production";
        try {
          // Save what is on screen first: a designer who presses Publish expects
          // the design they are looking at to be the one that goes live. If the
          // save fails we never flip, so a stale revision cannot be published.
          await persist(value);
          await publish(published);
        } catch (err) {
          toast.error(
            published
              ? `Could not publish ${config.label}`
              : `Could not unpublish ${config.label}`,
            {
              richColors: true,
              description: "Nothing was changed. Please try again.",
            },
          );
          // Rethrow so the editor rolls its optimistic badge back.
          throw err;
        }
        toast.success(
          published
            ? `${capitalize(config.label)} published`
            : `${capitalize(config.label)} unpublished`,
          {
            richColors: true,
            description: `${capitalize(config.label)} "${record.slug}" is now ${
              published ? "live" : "a draft"
            }.`,
          },
        );
      }}
      onPreview={() => {
        // A block has no public page. Saying so beats a dead route, and beats
        // hiding the button in a top bar shared by three resources.
        if (!config.previewPath) {
          toast.info("Blocks have no preview of their own", {
            description:
              "Drop this block into an invitation to see it on a real page.",
          });
          return;
        }
        route.push(config.previewPath(record.slug as string));
      }}
      onExit={async (value) => {
        if (value) await persist(value);
        route.replace(config.exitPath(record.id));
      }}
    />
  );

  // The library plugin records which document a block was inserted into — the
  // only moment that fact is knowable, and the basis of the royalty ledger.
  const host = config.host?.(record);
  return host ? (
    <BlockHostContext.Provider value={host}>{editor}</BlockHostContext.Provider>
  ) : (
    editor
  );
};
