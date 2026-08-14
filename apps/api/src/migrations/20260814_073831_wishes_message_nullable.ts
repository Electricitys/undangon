import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * `wishes.message` becomes nullable, so the table can hold a **code-less attendance
 * declaration** alongside a wish.
 *
 * The RSVP block used to hide its form entirely without a `?to=` guest code, which
 * meant a free-plan invitation (`maxGuests: 0` → no guests → no codes) could not ask
 * about attendance at all. It now shows a name field to a reader with no code and
 * posts here with no message. Those rows are filtered off the public wall by
 * `message: { exists: true }` in `WishesListHandler` and are only read in the host's
 * panel.
 *
 * `up` is safe and reversible in itself. **`down` is destructive** — see its comment.
 * Only `public.wishes` is touched: Wishes has no `versions` config, so there is no
 * `_wishes_v` mirror carrying a second copy of the column.
 */

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "wishes" ALTER COLUMN "message" DROP NOT NULL;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  /**
   * **This deletes rows.** `SET NOT NULL` fails outright while any NULL remains, so
   * reverting means deciding what happens to the attendance declarations — a row
   * shape the old schema simply cannot express.
   *
   * They are deleted rather than backfilled with `''`, because an empty string would
   * pass `message IS NOT NULL` and come back as a blank card on somebody's wedding
   * page. Losing a self-declared "Hadir" from a stranger is the smaller harm, and it
   * never fed a catered number — that lives on `guests.rsvp`, which this migration
   * does not touch.
   */
  await db.execute(sql`
   DELETE FROM "wishes" WHERE "message" IS NULL;
  ALTER TABLE "wishes" ALTER COLUMN "message" SET NOT NULL;`)
}
