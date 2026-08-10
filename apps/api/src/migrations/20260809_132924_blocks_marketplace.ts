import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Sellable blocks: the second marketplace unit.
 *
 * Four concerns in one file, because they cannot be separated — `licenses.block`
 * and `orders.block` reference `blocks`, and the `blocks` rewrite is what makes
 * that table referenceable:
 *
 * 1. **`blocks` rewritten.** It shipped as unused scaffolding: no team, no access
 *    control, no listing, a `tags` *relationship*, and a `content` column typed as
 *    an HTML string. It gains `role`, `team`, the shared `listing` group and a
 *    `tags` JSONB array; `thumbnail_asset` re-points from `media` to
 *    `media_thumbnails` to match templates. Dropping `blocks_rels` is safe
 *    precisely because nothing ever read or wrote this collection — that is also
 *    why this is a rewrite rather than a data migration.
 * 2. **`block_usages`** — the append-only royalty attribution ledger.
 * 3. **`licenses.block` and `orders.block`**, plus the `block_purchase` order
 *    type. `licenses.license_key` keeps its existing format for templates
 *    (`team:<t>:template:<id>`), so widening it to `team:<t>:<kind>:<id>` needed
 *    new columns and no data rewrite.
 * 4. **`plans.features_max_blocks`**, backfilled below.
 *
 * ### The backfill is load-bearing
 * `planEntitlements` reads a null numeric limit as **unlimited**, the same meaning
 * every sibling limit gives it. So a plain `ADD COLUMN` would hand every existing
 * plan — including the free tier — an uncapped block allowance on deploy, which is
 * exactly the write surface the quota exists to close. The `UPDATE` below lands
 * every pre-existing plan on the conservative floor instead.
 *
 * Consequence worth knowing before deploying: the seeded **paid** tiers are set to
 * that same floor, because `ensureSeedPlan` deliberately never modifies a plan that
 * already exists — prices and limits belong to the operator once customers are on
 * them. Raise `maxBlocks` on the live Personal (50) and Studio (unlimited) rows by
 * hand, or their subscribers get the free-tier ceiling. Same caveat, and same
 * remedy, as the `maxGuests` backfill in `20260809_073142_plan_guest_features`.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_blocks_role" AS ENUM('cover', 'header', 'hero', 'story', 'gallery', 'agenda', 'location', 'rsvp', 'wishes', 'gift', 'countdown', 'quote', 'footer', 'divider', 'other');
  CREATE TYPE "public"."enum_blocks_listing_status" AS ENUM('none', 'pending', 'listed', 'rejected', 'delisted');
  CREATE TYPE "public"."enum_blocks_listing_model" AS ENUM('free', 'included', 'exclusive');
  CREATE TYPE "public"."enum__blocks_v_version_role" AS ENUM('cover', 'header', 'hero', 'story', 'gallery', 'agenda', 'location', 'rsvp', 'wishes', 'gift', 'countdown', 'quote', 'footer', 'divider', 'other');
  CREATE TYPE "public"."enum__blocks_v_version_listing_status" AS ENUM('none', 'pending', 'listed', 'rejected', 'delisted');
  CREATE TYPE "public"."enum__blocks_v_version_listing_model" AS ENUM('free', 'included', 'exclusive');
  CREATE TYPE "public"."enum_block_usages_via" AS ENUM('free', 'plan', 'purchase');
  ALTER TYPE "public"."enum_orders_type" ADD VALUE 'block_purchase' BEFORE 'seat_addon';
  CREATE TABLE "block_usages" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"block_id" integer,
  	"designer_team_id" integer,
  	"host_invitation_id" integer,
  	"host_template_id" integer,
  	"team_id" integer,
  	"via" "enum_block_usages_via" DEFAULT 'free' NOT NULL,
  	"plan_slug" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "blocks_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_blocks_v_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "blocks_rels" CASCADE;
  DROP TABLE "_blocks_v_rels" CASCADE;
  ALTER TABLE "blocks" DROP CONSTRAINT "blocks_thumbnail_asset_id_media_id_fk";
  
  ALTER TABLE "_blocks_v" DROP CONSTRAINT "_blocks_v_version_thumbnail_asset_id_media_id_fk";
  
  ALTER TABLE "blocks" ALTER COLUMN "content" SET DEFAULT '{"version":1,"components":[],"styles":[],"fontFamilies":[],"assets":[]}'::jsonb;
  ALTER TABLE "_blocks_v" ALTER COLUMN "version_content" SET DEFAULT '{"version":1,"components":[],"styles":[],"fontFamilies":[],"assets":[]}'::jsonb;
  ALTER TABLE "blocks" ADD COLUMN "role" "enum_blocks_role" DEFAULT 'other';
  ALTER TABLE "blocks" ADD COLUMN "listing_status" "enum_blocks_listing_status" DEFAULT 'none';
  ALTER TABLE "blocks" ADD COLUMN "listing_model" "enum_blocks_listing_model" DEFAULT 'free';
  ALTER TABLE "blocks" ADD COLUMN "listing_price_cents" numeric DEFAULT 0;
  ALTER TABLE "blocks" ADD COLUMN "listing_currency" varchar DEFAULT 'IDR';
  ALTER TABLE "blocks" ADD COLUMN "listing_revenue_share_percent" numeric DEFAULT 30;
  ALTER TABLE "blocks" ADD COLUMN "listing_submitted_at" timestamp(3) with time zone;
  ALTER TABLE "blocks" ADD COLUMN "listing_listed_at" timestamp(3) with time zone;
  ALTER TABLE "blocks" ADD COLUMN "listing_review_note" varchar;
  ALTER TABLE "blocks" ADD COLUMN "tags" jsonb DEFAULT '["block"]'::jsonb;
  ALTER TABLE "blocks" ADD COLUMN "team_id" integer;
  ALTER TABLE "_blocks_v" ADD COLUMN "version_role" "enum__blocks_v_version_role" DEFAULT 'other';
  ALTER TABLE "_blocks_v" ADD COLUMN "version_listing_status" "enum__blocks_v_version_listing_status" DEFAULT 'none';
  ALTER TABLE "_blocks_v" ADD COLUMN "version_listing_model" "enum__blocks_v_version_listing_model" DEFAULT 'free';
  ALTER TABLE "_blocks_v" ADD COLUMN "version_listing_price_cents" numeric DEFAULT 0;
  ALTER TABLE "_blocks_v" ADD COLUMN "version_listing_currency" varchar DEFAULT 'IDR';
  ALTER TABLE "_blocks_v" ADD COLUMN "version_listing_revenue_share_percent" numeric DEFAULT 30;
  ALTER TABLE "_blocks_v" ADD COLUMN "version_listing_submitted_at" timestamp(3) with time zone;
  ALTER TABLE "_blocks_v" ADD COLUMN "version_listing_listed_at" timestamp(3) with time zone;
  ALTER TABLE "_blocks_v" ADD COLUMN "version_listing_review_note" varchar;
  ALTER TABLE "_blocks_v" ADD COLUMN "version_tags" jsonb DEFAULT '["block"]'::jsonb;
  ALTER TABLE "_blocks_v" ADD COLUMN "version_team_id" integer;
  ALTER TABLE "plans" ADD COLUMN "features_max_blocks" numeric;
  ALTER TABLE "orders" ADD COLUMN "block_id" integer;
  ALTER TABLE "licenses" ADD COLUMN "block_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "block_usages_id" integer;
  ALTER TABLE "block_usages" ADD CONSTRAINT "block_usages_block_id_blocks_id_fk" FOREIGN KEY ("block_id") REFERENCES "public"."blocks"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "block_usages" ADD CONSTRAINT "block_usages_designer_team_id_teams_id_fk" FOREIGN KEY ("designer_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "block_usages" ADD CONSTRAINT "block_usages_host_invitation_id_invitations_id_fk" FOREIGN KEY ("host_invitation_id") REFERENCES "public"."invitations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "block_usages" ADD CONSTRAINT "block_usages_host_template_id_templates_id_fk" FOREIGN KEY ("host_template_id") REFERENCES "public"."templates"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "block_usages" ADD CONSTRAINT "block_usages_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "block_usages_block_idx" ON "block_usages" USING btree ("block_id");
  CREATE INDEX "block_usages_designer_team_idx" ON "block_usages" USING btree ("designer_team_id");
  CREATE INDEX "block_usages_host_invitation_idx" ON "block_usages" USING btree ("host_invitation_id");
  CREATE INDEX "block_usages_host_template_idx" ON "block_usages" USING btree ("host_template_id");
  CREATE INDEX "block_usages_team_idx" ON "block_usages" USING btree ("team_id");
  CREATE INDEX "block_usages_via_idx" ON "block_usages" USING btree ("via");
  CREATE INDEX "block_usages_updated_at_idx" ON "block_usages" USING btree ("updated_at");
  CREATE INDEX "block_usages_created_at_idx" ON "block_usages" USING btree ("created_at");
  ALTER TABLE "blocks" ADD CONSTRAINT "blocks_thumbnail_asset_id_media_thumbnails_id_fk" FOREIGN KEY ("thumbnail_asset_id") REFERENCES "public"."media_thumbnails"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "blocks" ADD CONSTRAINT "blocks_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_blocks_v" ADD CONSTRAINT "_blocks_v_version_thumbnail_asset_id_media_thumbnails_id_fk" FOREIGN KEY ("version_thumbnail_asset_id") REFERENCES "public"."media_thumbnails"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_blocks_v" ADD CONSTRAINT "_blocks_v_version_team_id_teams_id_fk" FOREIGN KEY ("version_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_block_id_blocks_id_fk" FOREIGN KEY ("block_id") REFERENCES "public"."blocks"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "licenses" ADD CONSTRAINT "licenses_block_id_blocks_id_fk" FOREIGN KEY ("block_id") REFERENCES "public"."blocks"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_block_usages_fk" FOREIGN KEY ("block_usages_id") REFERENCES "public"."block_usages"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "blocks_role_idx" ON "blocks" USING btree ("role");
  CREATE INDEX "blocks_listing_listing_status_idx" ON "blocks" USING btree ("listing_status");
  CREATE INDEX "blocks_listing_listing_model_idx" ON "blocks" USING btree ("listing_model");
  CREATE INDEX "blocks_team_idx" ON "blocks" USING btree ("team_id");
  CREATE INDEX "_blocks_v_version_version_role_idx" ON "_blocks_v" USING btree ("version_role");
  CREATE INDEX "_blocks_v_version_listing_version_listing_status_idx" ON "_blocks_v" USING btree ("version_listing_status");
  CREATE INDEX "_blocks_v_version_listing_version_listing_model_idx" ON "_blocks_v" USING btree ("version_listing_model");
  CREATE INDEX "_blocks_v_version_version_team_idx" ON "_blocks_v" USING btree ("version_team_id");
  CREATE INDEX "orders_block_idx" ON "orders" USING btree ("block_id");
  CREATE INDEX "licenses_block_idx" ON "licenses" USING btree ("block_id");
  CREATE INDEX "payload_locked_documents_rels_block_usages_id_idx" ON "payload_locked_documents_rels" USING btree ("block_usages_id");`)

  // See the note above: null means unlimited, so every plan that predates this
  // column has to be given the floor explicitly. Runs in the same transaction as
  // the DDL, so a failure here leaves no half-migrated schema behind.
  await db.execute(sql`
    UPDATE "plans" SET "features_max_blocks" = 10 WHERE "features_max_blocks" IS NULL;
  `)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "blocks_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"tags_id" integer
  );
  
  CREATE TABLE "_blocks_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"tags_id" integer
  );
  
  ALTER TABLE "block_usages" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "block_usages" CASCADE;
  ALTER TABLE "blocks" DROP CONSTRAINT "blocks_thumbnail_asset_id_media_thumbnails_id_fk";
  
  ALTER TABLE "blocks" DROP CONSTRAINT "blocks_team_id_teams_id_fk";
  
  ALTER TABLE "_blocks_v" DROP CONSTRAINT "_blocks_v_version_thumbnail_asset_id_media_thumbnails_id_fk";
  
  ALTER TABLE "_blocks_v" DROP CONSTRAINT "_blocks_v_version_team_id_teams_id_fk";
  
  ALTER TABLE "orders" DROP CONSTRAINT "orders_block_id_blocks_id_fk";
  
  ALTER TABLE "licenses" DROP CONSTRAINT "licenses_block_id_blocks_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_block_usages_fk";
  
  ALTER TABLE "orders" ALTER COLUMN "type" SET DATA TYPE text;
  ALTER TABLE "orders" ALTER COLUMN "type" SET DEFAULT 'subscription'::text;
  DROP TYPE "public"."enum_orders_type";
  CREATE TYPE "public"."enum_orders_type" AS ENUM('subscription', 'template_purchase', 'seat_addon', 'team_create');
  ALTER TABLE "orders" ALTER COLUMN "type" SET DEFAULT 'subscription'::"public"."enum_orders_type";
  ALTER TABLE "orders" ALTER COLUMN "type" SET DATA TYPE "public"."enum_orders_type" USING "type"::"public"."enum_orders_type";
  DROP INDEX "blocks_role_idx";
  DROP INDEX "blocks_listing_listing_status_idx";
  DROP INDEX "blocks_listing_listing_model_idx";
  DROP INDEX "blocks_team_idx";
  DROP INDEX "_blocks_v_version_version_role_idx";
  DROP INDEX "_blocks_v_version_listing_version_listing_status_idx";
  DROP INDEX "_blocks_v_version_listing_version_listing_model_idx";
  DROP INDEX "_blocks_v_version_version_team_idx";
  DROP INDEX "orders_block_idx";
  DROP INDEX "licenses_block_idx";
  DROP INDEX "payload_locked_documents_rels_block_usages_id_idx";
  ALTER TABLE "blocks" ALTER COLUMN "content" SET DEFAULT '{}'::jsonb;
  ALTER TABLE "_blocks_v" ALTER COLUMN "version_content" SET DEFAULT '{}'::jsonb;
  ALTER TABLE "blocks_rels" ADD CONSTRAINT "blocks_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."blocks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "blocks_rels" ADD CONSTRAINT "blocks_rels_tags_fk" FOREIGN KEY ("tags_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_blocks_v_rels" ADD CONSTRAINT "_blocks_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_blocks_v_rels" ADD CONSTRAINT "_blocks_v_rels_tags_fk" FOREIGN KEY ("tags_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "blocks_rels_order_idx" ON "blocks_rels" USING btree ("order");
  CREATE INDEX "blocks_rels_parent_idx" ON "blocks_rels" USING btree ("parent_id");
  CREATE INDEX "blocks_rels_path_idx" ON "blocks_rels" USING btree ("path");
  CREATE INDEX "blocks_rels_tags_id_idx" ON "blocks_rels" USING btree ("tags_id");
  CREATE INDEX "_blocks_v_rels_order_idx" ON "_blocks_v_rels" USING btree ("order");
  CREATE INDEX "_blocks_v_rels_parent_idx" ON "_blocks_v_rels" USING btree ("parent_id");
  CREATE INDEX "_blocks_v_rels_path_idx" ON "_blocks_v_rels" USING btree ("path");
  CREATE INDEX "_blocks_v_rels_tags_id_idx" ON "_blocks_v_rels" USING btree ("tags_id");
  ALTER TABLE "blocks" ADD CONSTRAINT "blocks_thumbnail_asset_id_media_id_fk" FOREIGN KEY ("thumbnail_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_blocks_v" ADD CONSTRAINT "_blocks_v_version_thumbnail_asset_id_media_id_fk" FOREIGN KEY ("version_thumbnail_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "blocks" DROP COLUMN "role";
  ALTER TABLE "blocks" DROP COLUMN "listing_status";
  ALTER TABLE "blocks" DROP COLUMN "listing_model";
  ALTER TABLE "blocks" DROP COLUMN "listing_price_cents";
  ALTER TABLE "blocks" DROP COLUMN "listing_currency";
  ALTER TABLE "blocks" DROP COLUMN "listing_revenue_share_percent";
  ALTER TABLE "blocks" DROP COLUMN "listing_submitted_at";
  ALTER TABLE "blocks" DROP COLUMN "listing_listed_at";
  ALTER TABLE "blocks" DROP COLUMN "listing_review_note";
  ALTER TABLE "blocks" DROP COLUMN "tags";
  ALTER TABLE "blocks" DROP COLUMN "team_id";
  ALTER TABLE "_blocks_v" DROP COLUMN "version_role";
  ALTER TABLE "_blocks_v" DROP COLUMN "version_listing_status";
  ALTER TABLE "_blocks_v" DROP COLUMN "version_listing_model";
  ALTER TABLE "_blocks_v" DROP COLUMN "version_listing_price_cents";
  ALTER TABLE "_blocks_v" DROP COLUMN "version_listing_currency";
  ALTER TABLE "_blocks_v" DROP COLUMN "version_listing_revenue_share_percent";
  ALTER TABLE "_blocks_v" DROP COLUMN "version_listing_submitted_at";
  ALTER TABLE "_blocks_v" DROP COLUMN "version_listing_listed_at";
  ALTER TABLE "_blocks_v" DROP COLUMN "version_listing_review_note";
  ALTER TABLE "_blocks_v" DROP COLUMN "version_tags";
  ALTER TABLE "_blocks_v" DROP COLUMN "version_team_id";
  ALTER TABLE "plans" DROP COLUMN "features_max_blocks";
  ALTER TABLE "orders" DROP COLUMN "block_id";
  ALTER TABLE "licenses" DROP COLUMN "block_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "block_usages_id";
  DROP TYPE "public"."enum_blocks_role";
  DROP TYPE "public"."enum_blocks_listing_status";
  DROP TYPE "public"."enum_blocks_listing_model";
  DROP TYPE "public"."enum__blocks_v_version_role";
  DROP TYPE "public"."enum__blocks_v_version_listing_status";
  DROP TYPE "public"."enum__blocks_v_version_listing_model";
  DROP TYPE "public"."enum_block_usages_via";`)
}
