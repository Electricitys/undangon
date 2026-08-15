import type { ContentFieldDef } from "../../content-fields";

/**
 * The field the countdown block binds to, as a declaration.
 *
 * Kept beside the block rather than in `spec/`, because the block is what decides it —
 * but exported so the AI generator's assembler can guarantee it exists. A runtime block
 * is placed as a one-line type reference, so nothing in the generation pipeline would
 * otherwise discover that this section needs `content.values.eventDate`, and a generated
 * template would publish a countdown stuck in its no-date state.
 *
 * No `default`. A made-up wedding date is worse than none: the block's unset state says
 * something pleasant and true, whereas a placeholder date would count down to a day that
 * means nothing, and a customer might not notice before publishing.
 */
export const EVENT_DATE_FIELD: ContentFieldDef = {
  name: "eventDate",
  type: "date",
  control: "datetime",
  label: "Tanggal & waktu acara",
  helpText: "Dipakai untuk hitungan mundur menuju hari acara.",
};
