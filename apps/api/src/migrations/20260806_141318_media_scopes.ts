import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_media_scope" AS ENUM('team', 'platform');
  CREATE TYPE "public"."enum_media_kind" AS ENUM('photo', 'illustration', 'icon', 'shape', 'sticker', 'background', 'audio');
  ALTER TABLE "media" ADD COLUMN "team_id" integer;
  ALTER TABLE "media" ADD COLUMN "scope" "enum_media_scope" DEFAULT 'team';
  ALTER TABLE "media" ADD COLUMN "kind" "enum_media_kind" DEFAULT 'photo';
  ALTER TABLE "media" ADD CONSTRAINT "media_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "media_team_idx" ON "media" USING btree ("team_id");
  CREATE INDEX "media_scope_idx" ON "media" USING btree ("scope");
  CREATE INDEX "media_kind_idx" ON "media" USING btree ("kind");`)

  // --- Backfill -------------------------------------------------------------
  // `ADD COLUMN ... DEFAULT` already populated `scope`/`kind` on existing rows,
  // so only the two derived values below need work.

  // Pin every legacy asset to its uploader's personal team, so nothing changes
  // hands or disappears from a listing. `personal_key` is the reliable join —
  // it is exactly `personal:<ownerId>` and survives the owner FK being nulled
  // (see utils/ensure-personal-team.ts).
  await db.execute(sql`
    UPDATE "media" AS m
    SET "team_id" = t."id"
    FROM "teams" AS t
    WHERE m."team_id" IS NULL
      AND m."owner_id" IS NOT NULL
      AND t."personal_key" = 'personal:' || m."owner_id";`)

  // Ownerless rows keep team_id NULL on purpose: `canReadMedia`'s legacy branch
  // still matches them for their owner, and admins see everything regardless.

  await db.execute(sql`
    UPDATE "media" SET "kind" = 'audio' WHERE "mime_type" LIKE 'audio/%';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "media" DROP CONSTRAINT "media_team_id_teams_id_fk";
  
  DROP INDEX "media_team_idx";
  DROP INDEX "media_scope_idx";
  DROP INDEX "media_kind_idx";
  ALTER TABLE "media" DROP COLUMN "team_id";
  ALTER TABLE "media" DROP COLUMN "scope";
  ALTER TABLE "media" DROP COLUMN "kind";
  DROP TYPE "public"."enum_media_scope";
  DROP TYPE "public"."enum_media_kind";`)
}
