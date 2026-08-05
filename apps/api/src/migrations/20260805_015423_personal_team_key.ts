import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "teams" ADD COLUMN "personal_key" varchar;`)

  // Backfill the CANONICAL (oldest) personal team per owner only. Any duplicates
  // left over from the pre-fix race keep a NULL key — Postgres treats NULLs as
  // distinct, so the unique index below can be created without conflict, and the
  // duplicates remain deletable from /teams.
  await db.execute(sql`
    UPDATE "teams" SET "personal_key" = 'personal:' || "owner_id"
    WHERE "is_personal" AND "owner_id" IS NOT NULL
      AND "id" IN (
        SELECT MIN("id") FROM "teams"
        WHERE "is_personal" AND "owner_id" IS NOT NULL
        GROUP BY "owner_id"
      );`)

  await db.execute(
    sql`CREATE UNIQUE INDEX "teams_personal_key_idx" ON "teams" USING btree ("personal_key");`,
  )
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "teams_personal_key_idx";
  ALTER TABLE "teams" DROP COLUMN "personal_key";`)
}
