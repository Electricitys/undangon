import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_content_field_presets_fields_columns_control" AS ENUM('text', 'textarea', 'image', 'color', 'url', 'select', 'number', 'boolean', 'date', 'datetime');
  CREATE TYPE "public"."enum_content_field_presets_fields_control" AS ENUM('text', 'textarea', 'image', 'color', 'url', 'select', 'number', 'boolean', 'date', 'datetime', 'repeater');
  CREATE TYPE "public"."enum_content_field_presets_category" AS ENUM('wedding', 'engagement', 'birthday', 'baby', 'graduation', 'thanksgiving', 'corporate', 'other');
  CREATE TABLE "content_field_presets_fields_options" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "content_field_presets_fields_columns" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"label" varchar,
  	"control" "enum_content_field_presets_fields_columns_control" DEFAULT 'text',
  	"required" boolean DEFAULT false
  );
  
  CREATE TABLE "content_field_presets_fields" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"label" varchar NOT NULL,
  	"control" "enum_content_field_presets_fields_control" DEFAULT 'text' NOT NULL,
  	"group" varchar,
  	"required" boolean DEFAULT false,
  	"placeholder" varchar,
  	"help_text" varchar,
  	"default_value" varchar,
  	"item_label" varchar,
  	"min_items" numeric,
  	"max_items" numeric,
  	"default_rows" jsonb
  );
  
  CREATE TABLE "content_field_presets" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"category" "enum_content_field_presets_category" NOT NULL,
  	"label" varchar NOT NULL,
  	"description" varchar,
  	"is_active" boolean DEFAULT true,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "content_field_presets_id" integer;
  ALTER TABLE "content_field_presets_fields_options" ADD CONSTRAINT "content_field_presets_fields_options_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."content_field_presets_fields"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "content_field_presets_fields_columns" ADD CONSTRAINT "content_field_presets_fields_columns_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."content_field_presets_fields"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "content_field_presets_fields" ADD CONSTRAINT "content_field_presets_fields_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."content_field_presets"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "content_field_presets_fields_options_order_idx" ON "content_field_presets_fields_options" USING btree ("_order");
  CREATE INDEX "content_field_presets_fields_options_parent_id_idx" ON "content_field_presets_fields_options" USING btree ("_parent_id");
  CREATE INDEX "content_field_presets_fields_columns_order_idx" ON "content_field_presets_fields_columns" USING btree ("_order");
  CREATE INDEX "content_field_presets_fields_columns_parent_id_idx" ON "content_field_presets_fields_columns" USING btree ("_parent_id");
  CREATE INDEX "content_field_presets_fields_order_idx" ON "content_field_presets_fields" USING btree ("_order");
  CREATE INDEX "content_field_presets_fields_parent_id_idx" ON "content_field_presets_fields" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "content_field_presets_category_idx" ON "content_field_presets" USING btree ("category");
  CREATE INDEX "content_field_presets_updated_at_idx" ON "content_field_presets" USING btree ("updated_at");
  CREATE INDEX "content_field_presets_created_at_idx" ON "content_field_presets" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_content_field_presets_fk" FOREIGN KEY ("content_field_presets_id") REFERENCES "public"."content_field_presets"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_content_field_presets_id_idx" ON "payload_locked_documents_rels" USING btree ("content_field_presets_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "content_field_presets_fields_options" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "content_field_presets_fields_columns" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "content_field_presets_fields" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "content_field_presets" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "content_field_presets_fields_options" CASCADE;
  DROP TABLE "content_field_presets_fields_columns" CASCADE;
  DROP TABLE "content_field_presets_fields" CASCADE;
  DROP TABLE "content_field_presets" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_content_field_presets_fk";
  
  DROP INDEX "payload_locked_documents_rels_content_field_presets_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "content_field_presets_id";
  DROP TYPE "public"."enum_content_field_presets_fields_columns_control";
  DROP TYPE "public"."enum_content_field_presets_fields_control";
  DROP TYPE "public"."enum_content_field_presets_category";`)
}
