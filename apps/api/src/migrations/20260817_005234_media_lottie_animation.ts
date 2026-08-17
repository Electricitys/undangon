import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_media_kind" ADD VALUE 'animation';
  ALTER TABLE "media" ADD COLUMN "poster_asset_id" integer;
  ALTER TABLE "media" ADD CONSTRAINT "media_poster_asset_id_media_thumbnails_id_fk" FOREIGN KEY ("poster_asset_id") REFERENCES "public"."media_thumbnails"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "media_poster_asset_idx" ON "media" USING btree ("poster_asset_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "media" DROP CONSTRAINT "media_poster_asset_id_media_thumbnails_id_fk";
  
  ALTER TABLE "media" ALTER COLUMN "kind" SET DATA TYPE text;
  ALTER TABLE "media" ALTER COLUMN "kind" SET DEFAULT 'photo'::text;
  DROP TYPE "public"."enum_media_kind";
  CREATE TYPE "public"."enum_media_kind" AS ENUM('photo', 'illustration', 'icon', 'shape', 'sticker', 'background', 'audio');
  ALTER TABLE "media" ALTER COLUMN "kind" SET DEFAULT 'photo'::"public"."enum_media_kind";
  ALTER TABLE "media" ALTER COLUMN "kind" SET DATA TYPE "public"."enum_media_kind" USING "kind"::"public"."enum_media_kind";
  DROP INDEX "media_poster_asset_idx";
  ALTER TABLE "media" DROP COLUMN "poster_asset_id";`)
}
