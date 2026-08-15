import {
  findSourceIndex,
  isPlainRecord,
  upsertDataRecord,
  type ProjectDataLike,
} from "../content-fields/data-source";
import { REPEAT_DS_ID } from "./reserved";

/**
 * The arrays the plain Repeat block iterates.
 *
 * ## Why a data source for something with no data
 *
 * A `data-collection` renders one row per element of whatever
 * `em.DataSources.getValue(path)` returns, and **that is the only channel**:
 * `listDataSourceItems` reads `dataSource.path` (or a `DataSource` instance) and
 * nothing else, so a literal `[{}, {}, {}]` in `dataResolver.dataSource` yields `[]`
 * — zero rows, plus a `display:none` baked onto the template. `endIndex` is no help
 * either; it is clamped by `Math.min(actualItemCount - 1, …)`, so it can only shrink
 * a window that already exists.
 *
 * A repeater that repeats for **layout** rather than over a customer's answers
 * therefore still needs an array to point at. This is that array, twelve times over:
 * `repeat.counts.n1` … `repeat.counts.n12`, each holding that many empty objects.
 * Only `length` is ever read.
 *
 * The Repeat block's `count` trait works by rewriting the path.
 *
 * ## Injected on load, stripped on save
 *
 * It holds no user data and is byte-identical in every project, so persisting it
 * would put ~78 empty objects into every saved document to express a constant. The
 * `guest` source is treated the same way and for the same reason, through the same
 * two helpers.
 *
 * **It has to be injected into `projectData`, not passed as the `dataSources` init
 * option.** Measured: loading a `projectData` without a `dataSources` key resets the
 * option's sources, so the path resolves to nothing and every repeater renders one
 * row. The option alone silently does nothing.
 */

/**
 * The largest repeat the block offers.
 *
 * Twelve because it is the last Tailwind `grid-cols-*`, so a repeat can fill any
 * grid a designer can express — and because the array is built eagerly, which stops
 * being free somewhere well above this.
 */
export const MAX_REPEAT = 12;

/** The single record. Its keys are the only thing the block's trait selects between. */
export const REPEAT_RECORD_ID = "counts";

/** The binding path for a repeat of `count` rows. */
export const repeatCountPath = (count: number): string =>
  `${REPEAT_DS_ID}.${REPEAT_RECORD_ID}.n${clampRepeatCount(count)}`;

/**
 * A count the source can actually satisfy.
 *
 * **Never zero**, and that is load-bearing rather than defensive: an empty array
 * makes GrapesJS write `display:none` onto the collection's template item and bake it
 * into the saved stylesheet — the artifact `withoutCollectionArtifacts` exists to
 * sweep for content-field repeaters. Clamping here means the plain repeater cannot
 * produce it at all.
 */
export const clampRepeatCount = (count: unknown): number => {
  const parsed = Math.round(Number(count));
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(MAX_REPEAT, Math.max(1, parsed));
};

/** `{ n1: [{}], n2: [{},{}], … }`. Rebuilt per call so no caller can mutate a shared array. */
export const repeatCountsRecord = (): Record<string, unknown> => {
  const record: Record<string, unknown> = {};
  for (let n = 1; n <= MAX_REPEAT; n += 1) {
    record[`n${n}`] = Array.from({ length: n }, () => ({}));
  }
  return record;
};

/**
 * Adds the reserved `repeat` source, returning a NEW project object.
 *
 * Runs in the same place as `withGuestValues` and `withContentValues` — inside
 * `renderProjectData` before `grapesjs.init`, and on the editor's load path — so
 * every surface agrees by construction rather than by three call sites remembering.
 */
export function withRepeatCounts<T>(projectData: T): T {
  return upsertDataRecord(projectData, {
    sourceId: REPEAT_DS_ID,
    recordId: REPEAT_RECORD_ID,
    values: repeatCountsRecord(),
  });
}

/**
 * Drops the reserved `repeat` source on the way to storage.
 *
 * Unconditional, unlike `withoutContentValues`: this source is a constant, so there
 * is never a version of it worth keeping. The next load puts it back.
 */
export function withoutRepeatCounts<T>(projectData: T): T {
  if (!isPlainRecord(projectData)) return projectData;

  const pd = projectData as ProjectDataLike;
  const index = findSourceIndex(pd, REPEAT_DS_ID);
  if (index < 0) return projectData;

  const sources = pd.dataSources!.filter((_, i) => i !== index);
  return { ...pd, dataSources: sources } as T;
}
