import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "_plans_v_version_marketing_features" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_plans_v" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "_plans_v_version_marketing_features" CASCADE;
  DROP TABLE "_plans_v" CASCADE;
  DROP INDEX "plans__status_idx";
  ALTER TABLE "plans_marketing_features" ALTER COLUMN "label" SET NOT NULL;
  ALTER TABLE "plans" ALTER COLUMN "name" SET NOT NULL;
  ALTER TABLE "plans" ALTER COLUMN "slug" SET NOT NULL;
  ALTER TABLE "plans" DROP COLUMN "_status";
  DROP TYPE "public"."enum_plans_status";
  DROP TYPE "public"."enum__plans_v_version_audience";
  DROP TYPE "public"."enum__plans_v_version_interval";
  DROP TYPE "public"."enum__plans_v_version_status";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_plans_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__plans_v_version_audience" AS ENUM('customer', 'team', 'designer');
  CREATE TYPE "public"."enum__plans_v_version_interval" AS ENUM('free', 'one_time', 'monthly', 'yearly');
  CREATE TYPE "public"."enum__plans_v_version_status" AS ENUM('draft', 'published');
  CREATE TABLE "_plans_v_version_marketing_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_plans_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_name" varchar,
  	"version_slug" varchar,
  	"version_tagline" varchar,
  	"version_description" varchar,
  	"version_audience" "enum__plans_v_version_audience" DEFAULT 'customer',
  	"version_interval" "enum__plans_v_version_interval" DEFAULT 'free',
  	"version_price_cents" numeric DEFAULT 0,
  	"version_currency" varchar DEFAULT 'IDR',
  	"version_features_max_invitations" numeric,
  	"version_features_max_templates" numeric,
  	"version_features_storage_mb" numeric,
  	"version_features_seats" numeric DEFAULT 1,
  	"version_features_remove_watermark" boolean DEFAULT false,
  	"version_features_marketplace_access" boolean DEFAULT false,
  	"version_features_can_sell_templates" boolean DEFAULT false,
  	"version_is_active" boolean DEFAULT true,
  	"version_is_public" boolean DEFAULT true,
  	"version_is_default" boolean DEFAULT false,
  	"version_sort_order" numeric DEFAULT 0,
  	"version_badge" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "enum__plans_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean
  );
  
  ALTER TABLE "plans_marketing_features" ALTER COLUMN "label" DROP NOT NULL;
  ALTER TABLE "plans" ALTER COLUMN "name" DROP NOT NULL;
  ALTER TABLE "plans" ALTER COLUMN "slug" DROP NOT NULL;
  ALTER TABLE "plans" ADD COLUMN "_status" "enum_plans_status" DEFAULT 'draft';
  ALTER TABLE "_plans_v_version_marketing_features" ADD CONSTRAINT "_plans_v_version_marketing_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_plans_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_plans_v" ADD CONSTRAINT "_plans_v_parent_id_plans_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."plans"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "_plans_v_version_marketing_features_order_idx" ON "_plans_v_version_marketing_features" USING btree ("_order");
  CREATE INDEX "_plans_v_version_marketing_features_parent_id_idx" ON "_plans_v_version_marketing_features" USING btree ("_parent_id");
  CREATE INDEX "_plans_v_parent_idx" ON "_plans_v" USING btree ("parent_id");
  CREATE INDEX "_plans_v_version_version_slug_idx" ON "_plans_v" USING btree ("version_slug");
  CREATE INDEX "_plans_v_version_version_updated_at_idx" ON "_plans_v" USING btree ("version_updated_at");
  CREATE INDEX "_plans_v_version_version_created_at_idx" ON "_plans_v" USING btree ("version_created_at");
  CREATE INDEX "_plans_v_version_version__status_idx" ON "_plans_v" USING btree ("version__status");
  CREATE INDEX "_plans_v_created_at_idx" ON "_plans_v" USING btree ("created_at");
  CREATE INDEX "_plans_v_updated_at_idx" ON "_plans_v" USING btree ("updated_at");
  CREATE INDEX "_plans_v_latest_idx" ON "_plans_v" USING btree ("latest");
  CREATE INDEX "plans__status_idx" ON "plans" USING btree ("_status");`)
}
