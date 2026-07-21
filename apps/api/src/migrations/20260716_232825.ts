import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "media_thumbnails" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"alt" varchar NOT NULL,
  	"owner_id" integer,
  	"tags" jsonb DEFAULT '[]'::jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric,
  	"focal_x" numeric,
  	"focal_y" numeric,
  	"sizes_thumbnail_url" varchar,
  	"sizes_thumbnail_width" numeric,
  	"sizes_thumbnail_height" numeric,
  	"sizes_thumbnail_mime_type" varchar,
  	"sizes_thumbnail_filesize" numeric,
  	"sizes_thumbnail_filename" varchar
  );
  
  ALTER TABLE "media_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "media_rels" CASCADE;
  ALTER TABLE "templates" DROP CONSTRAINT "templates_thumbnail_asset_id_media_id_fk";
  
  ALTER TABLE "templates_rels" DROP CONSTRAINT "templates_rels_tags_fk";
  
  ALTER TABLE "_templates_v" DROP CONSTRAINT "_templates_v_version_thumbnail_asset_id_media_id_fk";
  
  ALTER TABLE "_templates_v_rels" DROP CONSTRAINT "_templates_v_rels_tags_fk";
  
  ALTER TABLE "invitations" DROP CONSTRAINT "invitations_thumbnail_asset_id_media_id_fk";
  
  ALTER TABLE "invitations_rels" DROP CONSTRAINT "invitations_rels_tags_fk";
  
  ALTER TABLE "_invitations_v" DROP CONSTRAINT "_invitations_v_version_thumbnail_asset_id_media_id_fk";
  
  ALTER TABLE "_invitations_v_rels" DROP CONSTRAINT "_invitations_v_rels_tags_fk";
  
  DROP INDEX "templates_rels_tags_id_idx";
  DROP INDEX "_templates_v_rels_tags_id_idx";
  DROP INDEX "invitations_rels_tags_id_idx";
  DROP INDEX "_invitations_v_rels_tags_id_idx";
  ALTER TABLE "media" ADD COLUMN "tags" jsonb DEFAULT '[]'::jsonb;
  ALTER TABLE "templates" ADD COLUMN "tags" jsonb DEFAULT '["template"]'::jsonb;
  ALTER TABLE "_templates_v" ADD COLUMN "version_tags" jsonb DEFAULT '["template"]'::jsonb;
  ALTER TABLE "invitations" ADD COLUMN "tags" jsonb DEFAULT '["invitation"]'::jsonb;
  ALTER TABLE "_invitations_v" ADD COLUMN "version_tags" jsonb DEFAULT '["invitation"]'::jsonb;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "media_thumbnails_id" integer;
  ALTER TABLE "media_thumbnails" ADD CONSTRAINT "media_thumbnails_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "media_thumbnails_owner_idx" ON "media_thumbnails" USING btree ("owner_id");
  CREATE INDEX "media_thumbnails_updated_at_idx" ON "media_thumbnails" USING btree ("updated_at");
  CREATE INDEX "media_thumbnails_created_at_idx" ON "media_thumbnails" USING btree ("created_at");
  CREATE UNIQUE INDEX "media_thumbnails_filename_idx" ON "media_thumbnails" USING btree ("filename");
  CREATE INDEX "media_thumbnails_sizes_thumbnail_sizes_thumbnail_filenam_idx" ON "media_thumbnails" USING btree ("sizes_thumbnail_filename");
  ALTER TABLE "templates" ADD CONSTRAINT "templates_thumbnail_asset_id_media_thumbnails_id_fk" FOREIGN KEY ("thumbnail_asset_id") REFERENCES "public"."media_thumbnails"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_templates_v" ADD CONSTRAINT "_templates_v_version_thumbnail_asset_id_media_thumbnails_id_fk" FOREIGN KEY ("version_thumbnail_asset_id") REFERENCES "public"."media_thumbnails"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "invitations" ADD CONSTRAINT "invitations_thumbnail_asset_id_media_thumbnails_id_fk" FOREIGN KEY ("thumbnail_asset_id") REFERENCES "public"."media_thumbnails"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_invitations_v" ADD CONSTRAINT "_invitations_v_version_thumbnail_asset_id_media_thumbnails_id_fk" FOREIGN KEY ("version_thumbnail_asset_id") REFERENCES "public"."media_thumbnails"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_media_thumbnails_fk" FOREIGN KEY ("media_thumbnails_id") REFERENCES "public"."media_thumbnails"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_media_thumbnails_id_idx" ON "payload_locked_documents_rels" USING btree ("media_thumbnails_id");
  ALTER TABLE "templates_rels" DROP COLUMN "tags_id";
  ALTER TABLE "_templates_v_rels" DROP COLUMN "tags_id";
  ALTER TABLE "invitations_rels" DROP COLUMN "tags_id";
  ALTER TABLE "_invitations_v_rels" DROP COLUMN "tags_id";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "media_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"tags_id" integer
  );
  
  ALTER TABLE "media_thumbnails" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "media_thumbnails" CASCADE;
  ALTER TABLE "templates" DROP CONSTRAINT "templates_thumbnail_asset_id_media_thumbnails_id_fk";
  
  ALTER TABLE "_templates_v" DROP CONSTRAINT "_templates_v_version_thumbnail_asset_id_media_thumbnails_id_fk";
  
  ALTER TABLE "invitations" DROP CONSTRAINT "invitations_thumbnail_asset_id_media_thumbnails_id_fk";
  
  ALTER TABLE "_invitations_v" DROP CONSTRAINT "_invitations_v_version_thumbnail_asset_id_media_thumbnails_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_media_thumbnails_fk";
  
  DROP INDEX "payload_locked_documents_rels_media_thumbnails_id_idx";
  ALTER TABLE "templates_rels" ADD COLUMN "tags_id" integer;
  ALTER TABLE "_templates_v_rels" ADD COLUMN "tags_id" integer;
  ALTER TABLE "invitations_rels" ADD COLUMN "tags_id" integer;
  ALTER TABLE "_invitations_v_rels" ADD COLUMN "tags_id" integer;
  ALTER TABLE "media_rels" ADD CONSTRAINT "media_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "media_rels" ADD CONSTRAINT "media_rels_tags_fk" FOREIGN KEY ("tags_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "media_rels_order_idx" ON "media_rels" USING btree ("order");
  CREATE INDEX "media_rels_parent_idx" ON "media_rels" USING btree ("parent_id");
  CREATE INDEX "media_rels_path_idx" ON "media_rels" USING btree ("path");
  CREATE INDEX "media_rels_tags_id_idx" ON "media_rels" USING btree ("tags_id");
  ALTER TABLE "templates" ADD CONSTRAINT "templates_thumbnail_asset_id_media_id_fk" FOREIGN KEY ("thumbnail_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "templates_rels" ADD CONSTRAINT "templates_rels_tags_fk" FOREIGN KEY ("tags_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_templates_v" ADD CONSTRAINT "_templates_v_version_thumbnail_asset_id_media_id_fk" FOREIGN KEY ("version_thumbnail_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_templates_v_rels" ADD CONSTRAINT "_templates_v_rels_tags_fk" FOREIGN KEY ("tags_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "invitations" ADD CONSTRAINT "invitations_thumbnail_asset_id_media_id_fk" FOREIGN KEY ("thumbnail_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "invitations_rels" ADD CONSTRAINT "invitations_rels_tags_fk" FOREIGN KEY ("tags_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_invitations_v" ADD CONSTRAINT "_invitations_v_version_thumbnail_asset_id_media_id_fk" FOREIGN KEY ("version_thumbnail_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_invitations_v_rels" ADD CONSTRAINT "_invitations_v_rels_tags_fk" FOREIGN KEY ("tags_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "templates_rels_tags_id_idx" ON "templates_rels" USING btree ("tags_id");
  CREATE INDEX "_templates_v_rels_tags_id_idx" ON "_templates_v_rels" USING btree ("tags_id");
  CREATE INDEX "invitations_rels_tags_id_idx" ON "invitations_rels" USING btree ("tags_id");
  CREATE INDEX "_invitations_v_rels_tags_id_idx" ON "_invitations_v_rels" USING btree ("tags_id");
  ALTER TABLE "media" DROP COLUMN "tags";
  ALTER TABLE "templates" DROP COLUMN "tags";
  ALTER TABLE "_templates_v" DROP COLUMN "version_tags";
  ALTER TABLE "invitations" DROP COLUMN "tags";
  ALTER TABLE "_invitations_v" DROP COLUMN "version_tags";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "media_thumbnails_id";`)
}
