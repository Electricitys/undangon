import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_blocks_visibility" AS ENUM('private', 'public', 'unlisted');
  CREATE TYPE "public"."enum__blocks_v_version_visibility" AS ENUM('private', 'public', 'unlisted');
  CREATE TABLE "keys" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"meta" jsonb,
  	"is_deleted" boolean,
  	"deleted_at" timestamp(3) with time zone,
  	"owner_id" integer NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"enable_a_p_i_key" boolean,
  	"api_key" varchar,
  	"api_key_index" varchar
  );
  
  CREATE TABLE "blocks" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"description" varchar,
  	"slug" varchar,
  	"visibility" "enum_blocks_visibility" DEFAULT 'private',
  	"cover_asset_id" integer,
  	"thumbnail_asset_id" integer,
  	"content" jsonb DEFAULT '{}'::jsonb,
  	"meta" jsonb DEFAULT '{}'::jsonb,
  	"owner_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "blocks_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"tags_id" integer
  );
  
  CREATE TABLE "_blocks_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_title" varchar NOT NULL,
  	"version_description" varchar,
  	"version_slug" varchar,
  	"version_visibility" "enum__blocks_v_version_visibility" DEFAULT 'private',
  	"version_cover_asset_id" integer,
  	"version_thumbnail_asset_id" integer,
  	"version_content" jsonb DEFAULT '{}'::jsonb,
  	"version_meta" jsonb DEFAULT '{}'::jsonb,
  	"version_owner_id" integer,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "_blocks_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"tags_id" integer
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "keys_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "blocks_id" integer;
  ALTER TABLE "payload_preferences_rels" ADD COLUMN "keys_id" integer;
  ALTER TABLE "keys" ADD CONSTRAINT "keys_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "blocks" ADD CONSTRAINT "blocks_cover_asset_id_media_id_fk" FOREIGN KEY ("cover_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "blocks" ADD CONSTRAINT "blocks_thumbnail_asset_id_media_id_fk" FOREIGN KEY ("thumbnail_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "blocks" ADD CONSTRAINT "blocks_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "blocks_rels" ADD CONSTRAINT "blocks_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."blocks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "blocks_rels" ADD CONSTRAINT "blocks_rels_tags_fk" FOREIGN KEY ("tags_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_blocks_v" ADD CONSTRAINT "_blocks_v_parent_id_blocks_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."blocks"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_blocks_v" ADD CONSTRAINT "_blocks_v_version_cover_asset_id_media_id_fk" FOREIGN KEY ("version_cover_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_blocks_v" ADD CONSTRAINT "_blocks_v_version_thumbnail_asset_id_media_id_fk" FOREIGN KEY ("version_thumbnail_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_blocks_v" ADD CONSTRAINT "_blocks_v_version_owner_id_users_id_fk" FOREIGN KEY ("version_owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_blocks_v_rels" ADD CONSTRAINT "_blocks_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_blocks_v_rels" ADD CONSTRAINT "_blocks_v_rels_tags_fk" FOREIGN KEY ("tags_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "keys_owner_idx" ON "keys" USING btree ("owner_id");
  CREATE INDEX "keys_updated_at_idx" ON "keys" USING btree ("updated_at");
  CREATE INDEX "keys_created_at_idx" ON "keys" USING btree ("created_at");
  CREATE UNIQUE INDEX "blocks_slug_idx" ON "blocks" USING btree ("slug");
  CREATE INDEX "blocks_cover_asset_idx" ON "blocks" USING btree ("cover_asset_id");
  CREATE INDEX "blocks_thumbnail_asset_idx" ON "blocks" USING btree ("thumbnail_asset_id");
  CREATE INDEX "blocks_owner_idx" ON "blocks" USING btree ("owner_id");
  CREATE INDEX "blocks_updated_at_idx" ON "blocks" USING btree ("updated_at");
  CREATE INDEX "blocks_created_at_idx" ON "blocks" USING btree ("created_at");
  CREATE INDEX "blocks_rels_order_idx" ON "blocks_rels" USING btree ("order");
  CREATE INDEX "blocks_rels_parent_idx" ON "blocks_rels" USING btree ("parent_id");
  CREATE INDEX "blocks_rels_path_idx" ON "blocks_rels" USING btree ("path");
  CREATE INDEX "blocks_rels_tags_id_idx" ON "blocks_rels" USING btree ("tags_id");
  CREATE INDEX "_blocks_v_parent_idx" ON "_blocks_v" USING btree ("parent_id");
  CREATE INDEX "_blocks_v_version_version_slug_idx" ON "_blocks_v" USING btree ("version_slug");
  CREATE INDEX "_blocks_v_version_version_cover_asset_idx" ON "_blocks_v" USING btree ("version_cover_asset_id");
  CREATE INDEX "_blocks_v_version_version_thumbnail_asset_idx" ON "_blocks_v" USING btree ("version_thumbnail_asset_id");
  CREATE INDEX "_blocks_v_version_version_owner_idx" ON "_blocks_v" USING btree ("version_owner_id");
  CREATE INDEX "_blocks_v_version_version_updated_at_idx" ON "_blocks_v" USING btree ("version_updated_at");
  CREATE INDEX "_blocks_v_version_version_created_at_idx" ON "_blocks_v" USING btree ("version_created_at");
  CREATE INDEX "_blocks_v_created_at_idx" ON "_blocks_v" USING btree ("created_at");
  CREATE INDEX "_blocks_v_updated_at_idx" ON "_blocks_v" USING btree ("updated_at");
  CREATE INDEX "_blocks_v_rels_order_idx" ON "_blocks_v_rels" USING btree ("order");
  CREATE INDEX "_blocks_v_rels_parent_idx" ON "_blocks_v_rels" USING btree ("parent_id");
  CREATE INDEX "_blocks_v_rels_path_idx" ON "_blocks_v_rels" USING btree ("path");
  CREATE INDEX "_blocks_v_rels_tags_id_idx" ON "_blocks_v_rels" USING btree ("tags_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_keys_fk" FOREIGN KEY ("keys_id") REFERENCES "public"."keys"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_blocks_fk" FOREIGN KEY ("blocks_id") REFERENCES "public"."blocks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_keys_fk" FOREIGN KEY ("keys_id") REFERENCES "public"."keys"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_keys_id_idx" ON "payload_locked_documents_rels" USING btree ("keys_id");
  CREATE INDEX "payload_locked_documents_rels_blocks_id_idx" ON "payload_locked_documents_rels" USING btree ("blocks_id");
  CREATE INDEX "payload_preferences_rels_keys_id_idx" ON "payload_preferences_rels" USING btree ("keys_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "keys" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "blocks" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "blocks_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_blocks_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_blocks_v_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "keys" CASCADE;
  DROP TABLE "blocks" CASCADE;
  DROP TABLE "blocks_rels" CASCADE;
  DROP TABLE "_blocks_v" CASCADE;
  DROP TABLE "_blocks_v_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_keys_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_blocks_fk";
  
  ALTER TABLE "payload_preferences_rels" DROP CONSTRAINT "payload_preferences_rels_keys_fk";
  
  DROP INDEX "payload_locked_documents_rels_keys_id_idx";
  DROP INDEX "payload_locked_documents_rels_blocks_id_idx";
  DROP INDEX "payload_preferences_rels_keys_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "keys_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "blocks_id";
  ALTER TABLE "payload_preferences_rels" DROP COLUMN "keys_id";
  DROP TYPE "public"."enum_blocks_visibility";
  DROP TYPE "public"."enum__blocks_v_version_visibility";`)
}
