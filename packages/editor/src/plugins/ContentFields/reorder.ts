import type { ContentFieldDef } from "../../content-fields";

/**
 * One field's place in the list: where it sits, and which section it sits under.
 *
 * The two travel together because a drag can change both at once — dropping a
 * field under a different heading in the grouped view *is* how it is re-homed —
 * and writing them as two separate commits would put a half-moved field on the
 * undo stack and re-run `syncRepeatBlocks` twice.
 *
 * `group` follows the same convention the stored schema uses: absent, never
 * empty. `null` is the explicit "no section", which is what a drop into the
 * ungrouped bucket means and what a plain `undefined` cannot say (see
 * {@link placeField}).
 */
export type FieldPlacement = { name: string; group?: string };

/** The section a placement belongs to, with `""`, `undefined` and absent as one. */
export const placementGroup = (item: FieldPlacement): string | null =>
  item.group || null;

/** Every field in list order, as a placement. */
export const placementsOf = (fields: ContentFieldDef[]): FieldPlacement[] =>
  fields.map((field) => ({
    name: field.name,
    ...(field.group && { group: field.group }),
  }));

const rehomed = (
  item: FieldPlacement,
  group: string | null | undefined,
): FieldPlacement => {
  if (group === undefined) return item;
  return group ? { name: item.name, group } : { name: item.name };
};

/**
 * Lift `name` out of `rows` and put it back at `index`, measured against the
 * list **as it was before the lift** — which is the only frame of reference a
 * drop has: the caller knows it landed above the fourth row, not that it landed
 * at position three of a list it has not seen yet.
 *
 * `group` is tri-state on purpose. `undefined` keeps the field where it lives
 * (a re-order within the flat list must not silently strip a section), `null`
 * clears it, and a string re-homes it. Squashing `null` and `undefined` together
 * is what would make dragging a field into the ungrouped bucket a no-op.
 */
export const placeField = (
  rows: FieldPlacement[],
  name: string,
  index: number,
  group?: string | null,
): FieldPlacement[] => {
  const from = rows.findIndex((row) => row.name === name);
  if (from < 0) return rows;

  const next = rows.slice();
  const [moved] = next.splice(from, 1);
  const to = Math.max(0, Math.min(index > from ? index - 1 : index, next.length));
  next.splice(to, 0, rehomed(moved!, group));
  return next;
};

/**
 * Step `name` one place through `rows`, or `null` when there is nowhere to go.
 *
 * The `null` is the point: it is both the move and the answer to "should the
 * button be disabled", so the arrow cannot be live on a field that cannot move.
 *
 * `withinGroup` is what the grouped view needs. There, one step up out of the
 * top of a section would land the field among another section's rows without
 * joining it — the view would re-group it straight back where it was, and the
 * click would read as broken. Restricted to its own section, an arrow at the
 * edge is simply disabled, which is honest. A drag is how you change sections.
 */
export const stepField = (
  rows: FieldPlacement[],
  name: string,
  direction: -1 | 1,
  opts: { withinGroup?: boolean } = {},
): FieldPlacement[] | null => {
  const from = rows.findIndex((row) => row.name === name);
  if (from < 0) return null;

  const self = rows[from]!;
  const peers = opts.withinGroup
    ? rows.filter((row) => placementGroup(row) === placementGroup(self))
    : rows;

  const swap = peers[peers.indexOf(self) + direction];
  if (!swap) return null;

  const target = rows.indexOf(swap);
  return placeField(rows, name, direction < 0 ? target : target + 1);
};

/**
 * The grouped view's section list, in first-appearance order — the same
 * derivation `groupContentFields` uses, over placements instead of fields, so
 * "move a section" and "render the sections" cannot disagree about what the
 * sections are.
 */
const groupsOf = (rows: FieldPlacement[]): (string | null)[] => {
  const seen: (string | null)[] = [];
  for (const row of rows) {
    const group = placementGroup(row);
    if (!seen.includes(group)) seen.push(group);
  }
  return seen;
};

/**
 * Block-move every field of `group` past the adjacent section, preserving the
 * order within every section — or `null` at the edge, which doubles as the
 * menu item's disabled state, the same contract as {@link stepField}.
 *
 * A section's position **is** its members' position in the flat list (group
 * order is first appearance — nothing else stores it), so moving a section is a
 * re-stitch of the flat list: the sections in their new order, each keeping its
 * own rows. One `reorder(placements)` commit, one undo step.
 *
 * `group: null` names the ungrouped bucket, which is a section like any other
 * in the grouped view and must be movable like one.
 */
export const moveGroup = (
  rows: FieldPlacement[],
  group: string | null,
  direction: -1 | 1,
): FieldPlacement[] | null => {
  const order = groupsOf(rows);
  const from = order.indexOf(group);
  if (from < 0) return null;

  const to = from + direction;
  if (to < 0 || to >= order.length) return null;

  const next = order.slice();
  [next[from], next[to]] = [next[to]!, next[from]!];

  return next.flatMap((name) =>
    rows.filter((row) => placementGroup(row) === name),
  );
};

/**
 * Re-home every field of `from` under `to`, keeping every position.
 *
 * `from: null` names the ungrouped bucket — assigning the "Details" fields a
 * real section is a legitimate act. Renaming **onto an existing section** is a
 * merge: the two share a heading afterwards, which the dialog states rather
 * than prevents. The `__layout` metadata move is the caller's half
 * (`renameGroupInLayout`) — this function only knows placements.
 */
export const renameGroup = (
  rows: FieldPlacement[],
  from: string | null,
  to: string,
): FieldPlacement[] =>
  rows.map((row) =>
    placementGroup(row) === from ? { name: row.name, group: to } : row,
  );
