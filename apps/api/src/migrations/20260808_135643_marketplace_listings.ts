import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_templates_listing_status" AS ENUM('none', 'pending', 'listed', 'rejected', 'delisted');
  CREATE TYPE "public"."enum_templates_listing_model" AS ENUM('free', 'included', 'exclusive');
  CREATE TYPE "public"."enum__templates_v_version_listing_status" AS ENUM('none', 'pending', 'listed', 'rejected', 'delisted');
  CREATE TYPE "public"."enum__templates_v_version_listing_model" AS ENUM('free', 'included', 'exclusive');
  ALTER TABLE "teams" ADD COLUMN "public_profile_is_public_designer" boolean DEFAULT false;
  ALTER TABLE "teams" ADD COLUMN "public_profile_display_name" varchar;
  ALTER TABLE "teams" ADD COLUMN "public_profile_bio" varchar;
  ALTER TABLE "teams" ADD COLUMN "public_profile_avatar_asset_id" integer;
  ALTER TABLE "templates" ADD COLUMN "listing_status" "enum_templates_listing_status" DEFAULT 'none';
  ALTER TABLE "templates" ADD COLUMN "listing_model" "enum_templates_listing_model" DEFAULT 'free';
  ALTER TABLE "templates" ADD COLUMN "listing_price_cents" numeric DEFAULT 0;
  ALTER TABLE "templates" ADD COLUMN "listing_currency" varchar DEFAULT 'IDR';
  ALTER TABLE "templates" ADD COLUMN "listing_revenue_share_percent" numeric DEFAULT 30;
  ALTER TABLE "templates" ADD COLUMN "listing_submitted_at" timestamp(3) with time zone;
  ALTER TABLE "templates" ADD COLUMN "listing_listed_at" timestamp(3) with time zone;
  ALTER TABLE "templates" ADD COLUMN "listing_review_note" varchar;
  ALTER TABLE "_templates_v" ADD COLUMN "version_listing_status" "enum__templates_v_version_listing_status" DEFAULT 'none';
  ALTER TABLE "_templates_v" ADD COLUMN "version_listing_model" "enum__templates_v_version_listing_model" DEFAULT 'free';
  ALTER TABLE "_templates_v" ADD COLUMN "version_listing_price_cents" numeric DEFAULT 0;
  ALTER TABLE "_templates_v" ADD COLUMN "version_listing_currency" varchar DEFAULT 'IDR';
  ALTER TABLE "_templates_v" ADD COLUMN "version_listing_revenue_share_percent" numeric DEFAULT 30;
  ALTER TABLE "_templates_v" ADD COLUMN "version_listing_submitted_at" timestamp(3) with time zone;
  ALTER TABLE "_templates_v" ADD COLUMN "version_listing_listed_at" timestamp(3) with time zone;
  ALTER TABLE "_templates_v" ADD COLUMN "version_listing_review_note" varchar;
  ALTER TABLE "teams" ADD CONSTRAINT "teams_public_profile_avatar_asset_id_media_id_fk" FOREIGN KEY ("public_profile_avatar_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "teams_public_profile_public_profile_avatar_asset_idx" ON "teams" USING btree ("public_profile_avatar_asset_id");
  CREATE INDEX "templates_listing_listing_status_idx" ON "templates" USING btree ("listing_status");
  CREATE INDEX "templates_listing_listing_model_idx" ON "templates" USING btree ("listing_model");
  CREATE INDEX "_templates_v_version_listing_version_listing_status_idx" ON "_templates_v" USING btree ("version_listing_status");
  CREATE INDEX "_templates_v_version_listing_version_listing_model_idx" ON "_templates_v" USING btree ("version_listing_model");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "teams" DROP CONSTRAINT "teams_public_profile_avatar_asset_id_media_id_fk";
  
  DROP INDEX "teams_public_profile_public_profile_avatar_asset_idx";
  DROP INDEX "templates_listing_listing_status_idx";
  DROP INDEX "templates_listing_listing_model_idx";
  DROP INDEX "_templates_v_version_listing_version_listing_status_idx";
  DROP INDEX "_templates_v_version_listing_version_listing_model_idx";
  ALTER TABLE "teams" DROP COLUMN "public_profile_is_public_designer";
  ALTER TABLE "teams" DROP COLUMN "public_profile_display_name";
  ALTER TABLE "teams" DROP COLUMN "public_profile_bio";
  ALTER TABLE "teams" DROP COLUMN "public_profile_avatar_asset_id";
  ALTER TABLE "templates" DROP COLUMN "listing_status";
  ALTER TABLE "templates" DROP COLUMN "listing_model";
  ALTER TABLE "templates" DROP COLUMN "listing_price_cents";
  ALTER TABLE "templates" DROP COLUMN "listing_currency";
  ALTER TABLE "templates" DROP COLUMN "listing_revenue_share_percent";
  ALTER TABLE "templates" DROP COLUMN "listing_submitted_at";
  ALTER TABLE "templates" DROP COLUMN "listing_listed_at";
  ALTER TABLE "templates" DROP COLUMN "listing_review_note";
  ALTER TABLE "_templates_v" DROP COLUMN "version_listing_status";
  ALTER TABLE "_templates_v" DROP COLUMN "version_listing_model";
  ALTER TABLE "_templates_v" DROP COLUMN "version_listing_price_cents";
  ALTER TABLE "_templates_v" DROP COLUMN "version_listing_currency";
  ALTER TABLE "_templates_v" DROP COLUMN "version_listing_revenue_share_percent";
  ALTER TABLE "_templates_v" DROP COLUMN "version_listing_submitted_at";
  ALTER TABLE "_templates_v" DROP COLUMN "version_listing_listed_at";
  ALTER TABLE "_templates_v" DROP COLUMN "version_listing_review_note";
  DROP TYPE "public"."enum_templates_listing_status";
  DROP TYPE "public"."enum_templates_listing_model";
  DROP TYPE "public"."enum__templates_v_version_listing_status";
  DROP TYPE "public"."enum__templates_v_version_listing_model";`)
}
