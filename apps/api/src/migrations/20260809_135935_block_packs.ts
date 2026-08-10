import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Block packs: a matching set of blocks sold as one purchase.
 *
 * Additive throughout — `block_packs` and its versions/rels tables, the
 * `block_pack_purchase` order type, and `block_pack_id` on `orders`, `licenses`
 * and `block_usages`. Nothing existing changes meaning, so there is no backfill.
 *
 * The design decision worth knowing before reading the code: a pack purchase
 * writes **one** licence row against the pack, not one per member block.
 * `licensedBlockSources` unions the two at entitlement time. That keeps
 * provisioning idempotent through the same unique `license_key` every other
 * purchase uses, and it is what makes a designer adding a block to a pack give
 * it to everyone who already bought that pack.
 *
 * `block_usages.block_pack_id` exists for the other side of that: because the
 * grant is resolved live rather than materialised, a royalty report would
 * otherwise have no way to tell a block bought on its own from the same block
 * reached through a bundle — and those are priced differently by definition.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_block_packs_visibility" AS ENUM('private', 'public', 'unlisted');
  CREATE TYPE "public"."enum_block_packs_listing_status" AS ENUM('none', 'pending', 'listed', 'rejected', 'delisted');
  CREATE TYPE "public"."enum_block_packs_listing_model" AS ENUM('free', 'included', 'exclusive');
  CREATE TYPE "public"."enum__block_packs_v_version_visibility" AS ENUM('private', 'public', 'unlisted');
  CREATE TYPE "public"."enum__block_packs_v_version_listing_status" AS ENUM('none', 'pending', 'listed', 'rejected', 'delisted');
  CREATE TYPE "public"."enum__block_packs_v_version_listing_model" AS ENUM('free', 'included', 'exclusive');
  ALTER TYPE "public"."enum_orders_type" ADD VALUE 'block_pack_purchase' BEFORE 'seat_addon';
  CREATE TABLE "block_packs" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"description" varchar,
  	"slug" varchar,
  	"visibility" "enum_block_packs_visibility" DEFAULT 'private',
  	"cover_asset_id" integer,
  	"meta" jsonb DEFAULT '{}'::jsonb,
  	"listing_status" "enum_block_packs_listing_status" DEFAULT 'none',
  	"listing_model" "enum_block_packs_listing_model" DEFAULT 'free',
  	"listing_price_cents" numeric DEFAULT 0,
  	"listing_currency" varchar DEFAULT 'IDR',
  	"listing_revenue_share_percent" numeric DEFAULT 30,
  	"listing_submitted_at" timestamp(3) with time zone,
  	"listing_listed_at" timestamp(3) with time zone,
  	"listing_review_note" varchar,
  	"tags" jsonb DEFAULT '["block-pack"]'::jsonb,
  	"owner_id" integer,
  	"team_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "block_packs_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"blocks_id" integer
  );
  
  CREATE TABLE "_block_packs_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_title" varchar NOT NULL,
  	"version_description" varchar,
  	"version_slug" varchar,
  	"version_visibility" "enum__block_packs_v_version_visibility" DEFAULT 'private',
  	"version_cover_asset_id" integer,
  	"version_meta" jsonb DEFAULT '{}'::jsonb,
  	"version_listing_status" "enum__block_packs_v_version_listing_status" DEFAULT 'none',
  	"version_listing_model" "enum__block_packs_v_version_listing_model" DEFAULT 'free',
  	"version_listing_price_cents" numeric DEFAULT 0,
  	"version_listing_currency" varchar DEFAULT 'IDR',
  	"version_listing_revenue_share_percent" numeric DEFAULT 30,
  	"version_listing_submitted_at" timestamp(3) with time zone,
  	"version_listing_listed_at" timestamp(3) with time zone,
  	"version_listing_review_note" varchar,
  	"version_tags" jsonb DEFAULT '["block-pack"]'::jsonb,
  	"version_owner_id" integer,
  	"version_team_id" integer,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "_block_packs_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"blocks_id" integer
  );
  
  ALTER TABLE "orders" ADD COLUMN "block_pack_id" integer;
  ALTER TABLE "licenses" ADD COLUMN "block_pack_id" integer;
  ALTER TABLE "block_usages" ADD COLUMN "block_pack_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "block_packs_id" integer;
  ALTER TABLE "block_packs" ADD CONSTRAINT "block_packs_cover_asset_id_media_id_fk" FOREIGN KEY ("cover_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "block_packs" ADD CONSTRAINT "block_packs_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "block_packs" ADD CONSTRAINT "block_packs_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "block_packs_rels" ADD CONSTRAINT "block_packs_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."block_packs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "block_packs_rels" ADD CONSTRAINT "block_packs_rels_blocks_fk" FOREIGN KEY ("blocks_id") REFERENCES "public"."blocks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_block_packs_v" ADD CONSTRAINT "_block_packs_v_parent_id_block_packs_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."block_packs"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_block_packs_v" ADD CONSTRAINT "_block_packs_v_version_cover_asset_id_media_id_fk" FOREIGN KEY ("version_cover_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_block_packs_v" ADD CONSTRAINT "_block_packs_v_version_owner_id_users_id_fk" FOREIGN KEY ("version_owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_block_packs_v" ADD CONSTRAINT "_block_packs_v_version_team_id_teams_id_fk" FOREIGN KEY ("version_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_block_packs_v_rels" ADD CONSTRAINT "_block_packs_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_block_packs_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_block_packs_v_rels" ADD CONSTRAINT "_block_packs_v_rels_blocks_fk" FOREIGN KEY ("blocks_id") REFERENCES "public"."blocks"("id") ON DELETE cascade ON UPDATE no action;
  CREATE UNIQUE INDEX "block_packs_slug_idx" ON "block_packs" USING btree ("slug");
  CREATE INDEX "block_packs_cover_asset_idx" ON "block_packs" USING btree ("cover_asset_id");
  CREATE INDEX "block_packs_listing_listing_status_idx" ON "block_packs" USING btree ("listing_status");
  CREATE INDEX "block_packs_listing_listing_model_idx" ON "block_packs" USING btree ("listing_model");
  CREATE INDEX "block_packs_owner_idx" ON "block_packs" USING btree ("owner_id");
  CREATE INDEX "block_packs_team_idx" ON "block_packs" USING btree ("team_id");
  CREATE INDEX "block_packs_updated_at_idx" ON "block_packs" USING btree ("updated_at");
  CREATE INDEX "block_packs_created_at_idx" ON "block_packs" USING btree ("created_at");
  CREATE INDEX "block_packs_rels_order_idx" ON "block_packs_rels" USING btree ("order");
  CREATE INDEX "block_packs_rels_parent_idx" ON "block_packs_rels" USING btree ("parent_id");
  CREATE INDEX "block_packs_rels_path_idx" ON "block_packs_rels" USING btree ("path");
  CREATE INDEX "block_packs_rels_blocks_id_idx" ON "block_packs_rels" USING btree ("blocks_id");
  CREATE INDEX "_block_packs_v_parent_idx" ON "_block_packs_v" USING btree ("parent_id");
  CREATE INDEX "_block_packs_v_version_version_slug_idx" ON "_block_packs_v" USING btree ("version_slug");
  CREATE INDEX "_block_packs_v_version_version_cover_asset_idx" ON "_block_packs_v" USING btree ("version_cover_asset_id");
  CREATE INDEX "_block_packs_v_version_listing_version_listing_status_idx" ON "_block_packs_v" USING btree ("version_listing_status");
  CREATE INDEX "_block_packs_v_version_listing_version_listing_model_idx" ON "_block_packs_v" USING btree ("version_listing_model");
  CREATE INDEX "_block_packs_v_version_version_owner_idx" ON "_block_packs_v" USING btree ("version_owner_id");
  CREATE INDEX "_block_packs_v_version_version_team_idx" ON "_block_packs_v" USING btree ("version_team_id");
  CREATE INDEX "_block_packs_v_version_version_updated_at_idx" ON "_block_packs_v" USING btree ("version_updated_at");
  CREATE INDEX "_block_packs_v_version_version_created_at_idx" ON "_block_packs_v" USING btree ("version_created_at");
  CREATE INDEX "_block_packs_v_created_at_idx" ON "_block_packs_v" USING btree ("created_at");
  CREATE INDEX "_block_packs_v_updated_at_idx" ON "_block_packs_v" USING btree ("updated_at");
  CREATE INDEX "_block_packs_v_rels_order_idx" ON "_block_packs_v_rels" USING btree ("order");
  CREATE INDEX "_block_packs_v_rels_parent_idx" ON "_block_packs_v_rels" USING btree ("parent_id");
  CREATE INDEX "_block_packs_v_rels_path_idx" ON "_block_packs_v_rels" USING btree ("path");
  CREATE INDEX "_block_packs_v_rels_blocks_id_idx" ON "_block_packs_v_rels" USING btree ("blocks_id");
  ALTER TABLE "orders" ADD CONSTRAINT "orders_block_pack_id_block_packs_id_fk" FOREIGN KEY ("block_pack_id") REFERENCES "public"."block_packs"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "licenses" ADD CONSTRAINT "licenses_block_pack_id_block_packs_id_fk" FOREIGN KEY ("block_pack_id") REFERENCES "public"."block_packs"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "block_usages" ADD CONSTRAINT "block_usages_block_pack_id_block_packs_id_fk" FOREIGN KEY ("block_pack_id") REFERENCES "public"."block_packs"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_block_packs_fk" FOREIGN KEY ("block_packs_id") REFERENCES "public"."block_packs"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "orders_block_pack_idx" ON "orders" USING btree ("block_pack_id");
  CREATE INDEX "licenses_block_pack_idx" ON "licenses" USING btree ("block_pack_id");
  CREATE INDEX "block_usages_block_pack_idx" ON "block_usages" USING btree ("block_pack_id");
  CREATE INDEX "payload_locked_documents_rels_block_packs_id_idx" ON "payload_locked_documents_rels" USING btree ("block_packs_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "block_packs" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "block_packs_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_block_packs_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_block_packs_v_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "block_packs" CASCADE;
  DROP TABLE "block_packs_rels" CASCADE;
  DROP TABLE "_block_packs_v" CASCADE;
  DROP TABLE "_block_packs_v_rels" CASCADE;
  ALTER TABLE "orders" DROP CONSTRAINT "orders_block_pack_id_block_packs_id_fk";
  
  ALTER TABLE "licenses" DROP CONSTRAINT "licenses_block_pack_id_block_packs_id_fk";
  
  ALTER TABLE "block_usages" DROP CONSTRAINT "block_usages_block_pack_id_block_packs_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_block_packs_fk";
  
  ALTER TABLE "orders" ALTER COLUMN "type" SET DATA TYPE text;
  ALTER TABLE "orders" ALTER COLUMN "type" SET DEFAULT 'subscription'::text;
  DROP TYPE "public"."enum_orders_type";
  CREATE TYPE "public"."enum_orders_type" AS ENUM('subscription', 'template_purchase', 'block_purchase', 'seat_addon', 'team_create');
  ALTER TABLE "orders" ALTER COLUMN "type" SET DEFAULT 'subscription'::"public"."enum_orders_type";
  ALTER TABLE "orders" ALTER COLUMN "type" SET DATA TYPE "public"."enum_orders_type" USING "type"::"public"."enum_orders_type";
  DROP INDEX "orders_block_pack_idx";
  DROP INDEX "licenses_block_pack_idx";
  DROP INDEX "block_usages_block_pack_idx";
  DROP INDEX "payload_locked_documents_rels_block_packs_id_idx";
  ALTER TABLE "orders" DROP COLUMN "block_pack_id";
  ALTER TABLE "licenses" DROP COLUMN "block_pack_id";
  ALTER TABLE "block_usages" DROP COLUMN "block_pack_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "block_packs_id";
  DROP TYPE "public"."enum_block_packs_visibility";
  DROP TYPE "public"."enum_block_packs_listing_status";
  DROP TYPE "public"."enum_block_packs_listing_model";
  DROP TYPE "public"."enum__block_packs_v_version_visibility";
  DROP TYPE "public"."enum__block_packs_v_version_listing_status";
  DROP TYPE "public"."enum__block_packs_v_version_listing_model";`)
}
