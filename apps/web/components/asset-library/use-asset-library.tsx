"use client";

import { useMemo } from "react";
import {
  useCreate,
  useDelete,
  useInfiniteList,
  useInvalidate,
  useUpdate,
  type CrudFilter,
} from "@refinedev/core";
import type { Media } from "@/components/providers/payload-types";
import { useSpace } from "@/components/providers/space-provider";
import { useUser } from "@/components/pages/panel/auth-route";
import { checkRBAC } from "@/components/providers/utils/check-rbac";
import { ADMIN_ROLES } from "@/components/constants";
import { renderBytes } from "@repo/ui/lib/utils";
import {
  compressImageForUpload,
  fileLabel,
  MAX_UPLOAD_BYTES,
  PLATFORM_MAX_EDGE,
  UPLOAD_MAX_EDGE,
  type CompressImageResult,
} from "@/components/utils/compress-image";
import type { MediaThumbnail } from "@/components/providers/payload-types";
import { captureLottiePoster } from "./capture-lottie-poster";
import {
  isAnimationFile,
  VIDEO_MAX_BYTES,
  type AssetTab,
  type MediaKind,
} from "./types";

export type UseAssetLibraryOptions = {
  tab: AssetTab;
  /** Filters the `library` tab; the other tabs are a team's own files. */
  kind?: MediaKind | null;
  /**
   * Narrows **every** tab to a set of kinds, for a picker that can only accept
   * some of them. Unlike `kind` above this is not a library-only sub-filter: a
   * customer's audio and video live in their own uploads, so a picker asking for
   * audio has to be able to narrow the tab they are actually standing on.
   */
  allowedKinds?: MediaKind[] | null;
  /** Free-text match against `alt`. */
  search?: string;
  /** Kind stamped on assets published to the platform library. Admins only. */
  uploadKind?: MediaKind;
  pageSize?: number;
};

export type UploadStage = "compressing" | "uploading" | "poster";

export type UploadOptions = {
  /** Progress signalling for the dropzone. Compression is silent when omitted. */
  onStage?: (stage: UploadStage) => void;
  /** Fired only when a smaller file actually replaced the original. */
  onCompressed?: (result: CompressImageResult) => void;
};

export type UseAssetLibraryResult = {
  assets: Media[];
  isLoading: boolean;
  /** True for admins — the only role that may curate the platform library. */
  isAdmin: boolean;
  /** Whether the signed-in user may upload to / delete from the current tab. */
  canManage: boolean;
  upload: (file: File, opts?: UploadOptions) => Promise<Media>;
  update: (id: number, values: Partial<Pick<Media, "alt" | "kind">>) => Promise<void>;
  remove: (id: number) => Promise<void>;
  refetch: () => void;
  pagination: {
    fetchNextPage: () => void;
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
  };
};

const DEFAULT_PAGE_SIZE = 24;

/**
 * The one data source behind every asset surface — the editor sidebar, the
 * editor picker dialog, and the `/media` library page.
 *
 * A tab is just a filter: `uploads` and `team` scope by `team`, `library` scopes
 * by `scope`. The server enforces the same thing independently
 * (`Media/access.ts`), so these filters decide which slice is *shown*, not who
 * is allowed to see it — dropping them would reveal the union of the user's own
 * teams, never somebody else's assets.
 */
export const useAssetLibrary = ({
  tab,
  kind,
  allowedKinds,
  search,
  uploadKind,
  pageSize = DEFAULT_PAGE_SIZE,
}: UseAssetLibraryOptions): UseAssetLibraryResult => {
  const { activeTeamId, personalTeam } = useSpace();
  const { user } = useUser();
  const invalidate = useInvalidate();

  const isAdmin = checkRBAC(user?.roles ?? [], ADMIN_ROLES);
  const isLibrary = tab === "library";

  const { mutateAsync: createAsset } = useCreate<Media>({ resource: "media" });
  const { mutateAsync: createThumbnail } = useCreate<MediaThumbnail>({
    resource: "media-thumbnails",
  });
  const { mutateAsync: updateAsset } = useUpdate<Media>();
  const { mutateAsync: deleteAsset } = useDelete<Media>();

  // The team an upload lands in, and the team the `uploads`/`team` tabs read.
  const teamId = tab === "uploads" ? (personalTeam?.id ?? null) : activeTeamId;

  const filters = useMemo<CrudFilter[]>(() => {
    const next: CrudFilter[] = [];

    if (isLibrary) {
      next.push({ field: "scope", operator: "eq", value: "platform" });
      if (kind) next.push({ field: "kind", operator: "eq", value: kind });
    } else {
      next.push({ field: "scope", operator: "eq", value: "team" });
      // Until `/teams/mine` resolves there is no team to scope by. Filtering on
      // a null id would ask the API for "assets with no team" — the legacy
      // bucket — so hold the query instead (see `queryOptions.enabled`).
      if (teamId) next.push({ field: "team", operator: "eq", value: teamId });
    }

    // Applied on every tab, unlike `kind` above — see the option's docblock.
    if (allowedKinds?.length) {
      next.push({ field: "kind", operator: "in", value: allowedKinds });
    }

    if (search?.trim()) {
      next.push({ field: "alt", operator: "contains", value: search.trim() });
    }

    return next;
  }, [isLibrary, kind, allowedKinds, teamId, search]);

  const { result, query } = useInfiniteList<Media>({
    resource: "media",
    filters,
    sorters: [{ field: "createdAt", order: "desc" }],
    pagination: { mode: "server", currentPage: 1, pageSize },
    queryOptions: {
      enabled: isLibrary || Boolean(teamId),
    },
  });

  const assets = useMemo(
    () => result.data?.pages.flatMap((page) => page.data) ?? [],
    [result.data],
  );

  // Every surface shares the `media` cache, so refresh all of them rather than
  // only the list this hook instance happens to be driving.
  //
  // `resourceAll`, not `list`: Refine keys infinite queries under
  // `action("infinite")` while `invalidates: ["list"]` only busts
  // `action("list")` — there is no "infinite" case in `useInvalidate` at all.
  // Since every asset surface is a `useInfiniteList`, "list" would silently
  // invalidate nothing and an upload would not appear until a full reload.
  // `resourceAll` targets the resource-level prefix, which covers both.
  const invalidateAll = () => invalidate({ resource: "media", invalidates: ["resourceAll"] });

  /**
   * Upload one asset.
   *
   * **The single funnel, and the only place `_file` is set** — so compressing here
   * makes "nothing reaches the API uncompressed" true by construction, for the
   * `/media` page, both editor asset surfaces, the panel `type: "asset"` field and
   * any future programmatic caller. Two dead-but-loaded upload surfaces exist
   * (`packages/ui`'s `FileButton`, and the `type: "file"` branch in
   * `form-input/index.tsx`); point either at this function and it inherits
   * compression rather than quietly bypassing it.
   */
  const upload = async (file: File, opts?: UploadOptions): Promise<Media> => {
    // Publishing to the platform library is a different write: no team (the
    // library belongs to nobody) and an explicit kind, which is what the
    // Library tab's filters are built on. `scope` is admin-only at the *field*
    // level, so a non-admin sending it just has it stripped server-side.
    const values = isLibrary
      ? { scope: "platform", kind: uploadKind ?? "photo" }
      : { team: teamId };

    /**
     * An animation is not an image and takes a different path through here.
     *
     * It skips compression (there is no bitmap to re-encode — `compressibleType`
     * would bail anyway, but saying so is clearer than relying on it), and it
     * gains a step: a still frame captured *after* the upload, from the
     * normalised JSON the API stored. Uploads are platform-library only for now,
     * which the API enforces in `normalizeLottieUpload`; the friendlier message
     * is here so an admin on the wrong tab is told why rather than getting a 403.
     */
    if (isAnimationFile(file)) {
      if (!isLibrary) {
        throw new Error(
          `${file.name} is an animation. Animations are curated: add them from the ` +
            `Library tab so every invitation can use them.`,
        );
      }
      return uploadAnimation(file, opts);
    }

    /**
     * Video has its own ceiling, and it is **higher** than `MAX_UPLOAD_BYTES` —
     * so it has to be checked here and exempted below, or a 9 MB clip would be
     * refused by the image limit with a message about optimising that never
     * happened.
     *
     * The two numbers answer different questions. `MAX_UPLOAD_BYTES` is "how big
     * may a photograph be *after* we have re-encoded it", which is a statement
     * about compression. This one is "how much of one file will we stream from
     * our own disk to every guest", which is a statement about not having a CDN
     * — see ADR 0025. The server refuses independently in
     * `enforceVideoSizeLimit`; an API-key caller never reaches this line.
     */
    const isVideo = file.type.startsWith("video/");
    if (isVideo && file.size > VIDEO_MAX_BYTES) {
      throw new Error(
        `${file.name} is ${renderBytes(file.size)} — video is served straight from ` +
          `our own server, so the limit is ${renderBytes(VIDEO_MAX_BYTES)}. Compress ` +
          `it first, or embed it from YouTube or Vimeo instead.`,
      );
    }

    // Derived from the *original* name, before any rename to `.webp`. `alt` is a
    // human label, it is `required` server-side, and it is what the search box
    // filters on — so it must read `IMG_4821`, not `IMG_4821.webp`.
    const label = fileLabel(file.name);

    opts?.onStage?.("compressing");
    // Never throws and always returns something uploadable — a JPEG/PNG becomes a
    // capped WebP, anything else (or any bail-out) comes back untouched.
    // The platform library gets more headroom: curated art uploaded by an admin
    // from a desktop, reused across many invitations.
    const optimised = await compressImageForUpload(file, {
      maxEdge: isLibrary ? PLATFORM_MAX_EDGE : UPLOAD_MAX_EDGE,
      quality: isLibrary ? 0.9 : 0.82,
    });
    if (optimised.compressed) opts?.onCompressed?.(optimised);

    // Checked here rather than in the dropzone for two reasons: it is the
    // *compressed* size that matters, and a programmatic caller that never touches
    // a dropzone is still bound by it.
    if (!isVideo && optimised.file.size > MAX_UPLOAD_BYTES) {
      throw new Error(
        `${file.name} is still ${renderBytes(optimised.file.size)} after optimising — ` +
          `the limit is ${renderBytes(MAX_UPLOAD_BYTES)}.`,
      );
    }

    opts?.onStage?.("uploading");
    const { data } = await createAsset({
      values: {
        // `_file` is the data provider's convention for multipart uploads —
        // stripped from the body and passed to the SDK (see data-provider.ts).
        _file: optimised.file,
        alt: label,
        ...values,
      },
    });
    invalidateAll();
    return data;
  };

  /**
   * Uploads a `.lottie` / `.json` animation, then gives it a still.
   *
   * The poster is a `media-thumbnails` row, not a `media` one — the same
   * distinction `templates.thumbnailAsset` draws. It is derived, it must not
   * appear in the library an admin is curating, and it does not count against a
   * storage quota.
   *
   * A failed capture is **not** a failed upload. The animation is already stored
   * and usable; what it loses is the still that would have covered a blocked
   * player, and an admin can re-upload to try again. Throwing here would discard
   * a good asset over a canvas that would not paint.
   */
  const uploadAnimation = async (file: File, opts?: UploadOptions): Promise<Media> => {
    const label = fileLabel(file.name);

    opts?.onStage?.("uploading");
    const { data: asset } = await createAsset({
      values: {
        _file: file,
        alt: label,
        scope: "platform",
        // `deriveAnimationKind` sets this server-side from the pinned mime type
        // as well; sending it keeps the optimistic cache honest in the meantime.
        kind: "animation",
      },
    });

    if (asset?.url) {
      opts?.onStage?.("poster");
      const poster = await captureLottiePoster(asset.url, label);
      if (poster) {
        try {
          const { data: thumb } = await createThumbnail({
            values: { _file: poster.file, alt: `${label} poster` },
          });
          if (thumb?.id) {
            await updateAsset({ resource: "media", id: asset.id, values: { posterAsset: thumb.id } });
          }
        } catch {
          // See the note above — a still is worth less than the asset itself.
        }
      }
    }

    invalidateAll();
    return asset;
  };

  const update = async (
    id: number,
    values: Partial<Pick<Media, "alt" | "kind">>,
  ): Promise<void> => {
    await updateAsset({ resource: "media", id, values });
    invalidateAll();
  };

  const remove = async (id: number): Promise<void> => {
    await deleteAsset({ resource: "media", id });
    invalidateAll();
  };

  return {
    assets,
    isLoading: query.isLoading,
    isAdmin,
    canManage: !isLibrary || isAdmin,
    upload,
    update,
    remove,
    refetch: query.refetch,
    pagination: {
      fetchNextPage: query.fetchNextPage,
      hasNextPage: result.hasNextPage ?? false,
      isFetchingNextPage: query.isFetchingNextPage,
    },
  };
};
