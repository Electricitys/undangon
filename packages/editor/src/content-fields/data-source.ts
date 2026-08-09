/**
 * The one primitive both reserved data sources are built on.
 *
 * Two things now hang values off a GrapesJS data source at render time: the
 * customer's answers to the designer's **content fields** (`content.values.*`),
 * and the **guest** a personalised link resolves to (`guest.values.*`). They have
 * the same shape — one source, one record, replaced wholesale before
 * `grapesjs.init` — and had the same three subtle requirements, so writing the
 * second one by copying the first would have meant two places to get those
 * requirements wrong.
 *
 * The requirements, which are why this is not a two-line spread:
 *
 * 1. **Non-mutating.** Callers pass a document Next may have cached and the
 *    editor holds in a `useMemo`. Mutating it would leak one invitation's values
 *    into another render. Only the touched source is cloned; `pages` — much the
 *    largest part — is shared by reference.
 * 2. **Creates what is missing.** A template authored before either feature has
 *    no such source, and must still render rather than throw.
 * 3. **Exactly one record.** Both sources are single-record by construction, and
 *    every binding path assumes it. Appending rather than replacing would leave a
 *    stale record that resolvers might pick instead.
 *
 * Kept free of React and of `grapesjs` itself so a server component — and
 * `apps/api` — can import it without pulling the editor into their bundle.
 */

export type DataSourceLike = {
  id?: unknown;
  schema?: Record<string, Record<string, unknown>>;
  records?: Array<Record<string, unknown>>;
  [key: string]: unknown;
};

export type ProjectDataLike = {
  dataSources?: DataSourceLike[];
  [key: string]: unknown;
};

export const isPlainRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Index of the source with this id, or `-1`. */
export const findSourceIndex = (pd: ProjectDataLike, id: string): number =>
  Array.isArray(pd.dataSources)
    ? pd.dataSources.findIndex((ds) => ds?.id === id)
    : -1;

/**
 * Replaces the single record of a reserved data source, returning a NEW project.
 *
 * `fallbackSchema` is applied **only when the source has to be created**. An
 * existing source keeps whatever schema it already carries, because for
 * `content` that schema *is* the designer's field definitions — overwriting it
 * would erase the contract the whole feature is built on.
 */
export const upsertDataRecord = <T>(
  projectData: T,
  options: {
    sourceId: string;
    recordId: string;
    values: Record<string, unknown>;
    fallbackSchema?: Record<string, Record<string, unknown>>;
  },
): T => {
  if (!isPlainRecord(projectData)) return projectData;

  const pd = projectData as ProjectDataLike;
  const sources = Array.isArray(pd.dataSources) ? [...pd.dataSources] : [];
  const index = findSourceIndex(pd, options.sourceId);
  const existing = index >= 0 ? sources[index]! : undefined;

  const next: DataSourceLike = {
    ...(existing ?? {
      id: options.sourceId,
      schema: options.fallbackSchema ?? {},
    }),
    records: [{ ...options.values, id: options.recordId }],
  };

  if (index >= 0) sources[index] = next;
  else sources.push(next);

  return { ...pd, dataSources: sources } as T;
};
