import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_plans_audience" AS ENUM('customer', 'team', 'designer');
  CREATE TYPE "public"."enum_plans_interval" AS ENUM('free', 'one_time', 'monthly', 'yearly');
  CREATE TYPE "public"."enum__plans_v_version_audience" AS ENUM('customer', 'team', 'designer');
  CREATE TYPE "public"."enum__plans_v_version_interval" AS ENUM('free', 'one_time', 'monthly', 'yearly');
  CREATE TYPE "public"."enum_subscriptions_status" AS ENUM('trialing', 'active', 'past_due', 'canceled', 'expired');
  CREATE TYPE "public"."enum_subscriptions_source" AS ENUM('manual', 'comp', 'migration');
  CREATE TYPE "public"."enum_orders_type" AS ENUM('subscription', 'template_purchase');
  CREATE TYPE "public"."enum_orders_status" AS ENUM('pending', 'paid', 'canceled', 'refunded');
  CREATE TYPE "public"."enum_licenses_kind" AS ENUM('purchase', 'grant');
  CREATE TYPE "public"."enum_licenses_status" AS ENUM('active', 'revoked');
  CREATE TYPE "public"."enum_template_usages_via" AS ENUM('free', 'plan', 'purchase');
  CREATE TABLE "plans_marketing_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar
  );
  
  CREATE TABLE "_plans_v_version_marketing_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "subscriptions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"team_id" integer NOT NULL,
  	"plan_id" integer NOT NULL,
  	"status" "enum_subscriptions_status" DEFAULT 'active' NOT NULL,
  	"active_key" varchar,
  	"seats" numeric,
  	"starts_at" timestamp(3) with time zone,
  	"current_period_end" timestamp(3) with time zone,
  	"canceled_at" timestamp(3) with time zone,
  	"source" "enum_subscriptions_source" DEFAULT 'manual',
  	"order_id" integer,
  	"note" varchar,
  	"granted_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "orders" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order_number" varchar,
  	"type" "enum_orders_type" DEFAULT 'subscription' NOT NULL,
  	"status" "enum_orders_status" DEFAULT 'pending' NOT NULL,
  	"team_id" integer NOT NULL,
  	"requested_by_id" integer,
  	"plan_id" integer,
  	"template_id" integer,
  	"seller_team_id" integer,
  	"amount_cents" numeric DEFAULT 0,
  	"currency" varchar DEFAULT 'IDR',
  	"payment_ref" varchar,
  	"platform_fee_cents" numeric DEFAULT 0,
  	"seller_net_cents" numeric DEFAULT 0,
  	"paid_at" timestamp(3) with time zone,
  	"recorded_by_id" integer,
  	"note" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "licenses" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"team_id" integer NOT NULL,
  	"template_id" integer NOT NULL,
  	"license_key" varchar,
  	"kind" "enum_licenses_kind" DEFAULT 'purchase' NOT NULL,
  	"status" "enum_licenses_status" DEFAULT 'active' NOT NULL,
  	"order_id" integer,
  	"expires_at" timestamp(3) with time zone,
  	"granted_by_id" integer,
  	"note" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "template_usages" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"template_id" integer NOT NULL,
  	"designer_team_id" integer,
  	"invitation_id" integer,
  	"team_id" integer NOT NULL,
  	"via" "enum_template_usages_via" DEFAULT 'free' NOT NULL,
  	"plan_slug" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "plans" ALTER COLUMN "price_cents" SET DEFAULT 0;
  ALTER TABLE "plans" ALTER COLUMN "currency" SET DEFAULT 'IDR';
  ALTER TABLE "_plans_v" ALTER COLUMN "version_price_cents" SET DEFAULT 0;
  ALTER TABLE "_plans_v" ALTER COLUMN "version_currency" SET DEFAULT 'IDR';
  ALTER TABLE "plans" ADD COLUMN "tagline" varchar;
  ALTER TABLE "plans" ADD COLUMN "description" varchar;
  ALTER TABLE "plans" ADD COLUMN "audience" "enum_plans_audience" DEFAULT 'customer';
  ALTER TABLE "plans" ADD COLUMN "interval" "enum_plans_interval" DEFAULT 'free';
  ALTER TABLE "plans" ADD COLUMN "features_max_invitations" numeric;
  ALTER TABLE "plans" ADD COLUMN "features_max_templates" numeric;
  ALTER TABLE "plans" ADD COLUMN "features_storage_mb" numeric;
  ALTER TABLE "plans" ADD COLUMN "features_seats" numeric DEFAULT 1;
  ALTER TABLE "plans" ADD COLUMN "features_remove_watermark" boolean DEFAULT false;
  ALTER TABLE "plans" ADD COLUMN "features_marketplace_access" boolean DEFAULT false;
  ALTER TABLE "plans" ADD COLUMN "features_can_sell_templates" boolean DEFAULT false;
  ALTER TABLE "plans" ADD COLUMN "is_active" boolean DEFAULT true;
  ALTER TABLE "plans" ADD COLUMN "is_public" boolean DEFAULT true;
  ALTER TABLE "plans" ADD COLUMN "is_default" boolean DEFAULT false;
  ALTER TABLE "plans" ADD COLUMN "sort_order" numeric DEFAULT 0;
  ALTER TABLE "plans" ADD COLUMN "badge" varchar;
  ALTER TABLE "_plans_v" ADD COLUMN "version_tagline" varchar;
  ALTER TABLE "_plans_v" ADD COLUMN "version_description" varchar;
  ALTER TABLE "_plans_v" ADD COLUMN "version_audience" "enum__plans_v_version_audience" DEFAULT 'customer';
  ALTER TABLE "_plans_v" ADD COLUMN "version_interval" "enum__plans_v_version_interval" DEFAULT 'free';
  ALTER TABLE "_plans_v" ADD COLUMN "version_features_max_invitations" numeric;
  ALTER TABLE "_plans_v" ADD COLUMN "version_features_max_templates" numeric;
  ALTER TABLE "_plans_v" ADD COLUMN "version_features_storage_mb" numeric;
  ALTER TABLE "_plans_v" ADD COLUMN "version_features_seats" numeric DEFAULT 1;
  ALTER TABLE "_plans_v" ADD COLUMN "version_features_remove_watermark" boolean DEFAULT false;
  ALTER TABLE "_plans_v" ADD COLUMN "version_features_marketplace_access" boolean DEFAULT false;
  ALTER TABLE "_plans_v" ADD COLUMN "version_features_can_sell_templates" boolean DEFAULT false;
  ALTER TABLE "_plans_v" ADD COLUMN "version_is_active" boolean DEFAULT true;
  ALTER TABLE "_plans_v" ADD COLUMN "version_is_public" boolean DEFAULT true;
  ALTER TABLE "_plans_v" ADD COLUMN "version_is_default" boolean DEFAULT false;
  ALTER TABLE "_plans_v" ADD COLUMN "version_sort_order" numeric DEFAULT 0;
  ALTER TABLE "_plans_v" ADD COLUMN "version_badge" varchar;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "subscriptions_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "orders_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "licenses_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "template_usages_id" integer;
  ALTER TABLE "plans_marketing_features" ADD CONSTRAINT "plans_marketing_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."plans"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_plans_v_version_marketing_features" ADD CONSTRAINT "_plans_v_version_marketing_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_plans_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_granted_by_id_users_id_fk" FOREIGN KEY ("granted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_requested_by_id_users_id_fk" FOREIGN KEY ("requested_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_template_id_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."templates"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_seller_team_id_teams_id_fk" FOREIGN KEY ("seller_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_recorded_by_id_users_id_fk" FOREIGN KEY ("recorded_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "licenses" ADD CONSTRAINT "licenses_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "licenses" ADD CONSTRAINT "licenses_template_id_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."templates"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "licenses" ADD CONSTRAINT "licenses_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "licenses" ADD CONSTRAINT "licenses_granted_by_id_users_id_fk" FOREIGN KEY ("granted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "template_usages" ADD CONSTRAINT "template_usages_template_id_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."templates"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "template_usages" ADD CONSTRAINT "template_usages_designer_team_id_teams_id_fk" FOREIGN KEY ("designer_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "template_usages" ADD CONSTRAINT "template_usages_invitation_id_invitations_id_fk" FOREIGN KEY ("invitation_id") REFERENCES "public"."invitations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "template_usages" ADD CONSTRAINT "template_usages_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "plans_marketing_features_order_idx" ON "plans_marketing_features" USING btree ("_order");
  CREATE INDEX "plans_marketing_features_parent_id_idx" ON "plans_marketing_features" USING btree ("_parent_id");
  CREATE INDEX "_plans_v_version_marketing_features_order_idx" ON "_plans_v_version_marketing_features" USING btree ("_order");
  CREATE INDEX "_plans_v_version_marketing_features_parent_id_idx" ON "_plans_v_version_marketing_features" USING btree ("_parent_id");
  CREATE INDEX "subscriptions_team_idx" ON "subscriptions" USING btree ("team_id");
  CREATE INDEX "subscriptions_plan_idx" ON "subscriptions" USING btree ("plan_id");
  CREATE INDEX "subscriptions_status_idx" ON "subscriptions" USING btree ("status");
  CREATE UNIQUE INDEX "subscriptions_active_key_idx" ON "subscriptions" USING btree ("active_key");
  CREATE INDEX "subscriptions_current_period_end_idx" ON "subscriptions" USING btree ("current_period_end");
  CREATE INDEX "subscriptions_order_idx" ON "subscriptions" USING btree ("order_id");
  CREATE INDEX "subscriptions_granted_by_idx" ON "subscriptions" USING btree ("granted_by_id");
  CREATE INDEX "subscriptions_updated_at_idx" ON "subscriptions" USING btree ("updated_at");
  CREATE INDEX "subscriptions_created_at_idx" ON "subscriptions" USING btree ("created_at");
  CREATE UNIQUE INDEX "orders_order_number_idx" ON "orders" USING btree ("order_number");
  CREATE INDEX "orders_status_idx" ON "orders" USING btree ("status");
  CREATE INDEX "orders_team_idx" ON "orders" USING btree ("team_id");
  CREATE INDEX "orders_requested_by_idx" ON "orders" USING btree ("requested_by_id");
  CREATE INDEX "orders_plan_idx" ON "orders" USING btree ("plan_id");
  CREATE INDEX "orders_template_idx" ON "orders" USING btree ("template_id");
  CREATE INDEX "orders_seller_team_idx" ON "orders" USING btree ("seller_team_id");
  CREATE INDEX "orders_recorded_by_idx" ON "orders" USING btree ("recorded_by_id");
  CREATE INDEX "orders_updated_at_idx" ON "orders" USING btree ("updated_at");
  CREATE INDEX "orders_created_at_idx" ON "orders" USING btree ("created_at");
  CREATE INDEX "licenses_team_idx" ON "licenses" USING btree ("team_id");
  CREATE INDEX "licenses_template_idx" ON "licenses" USING btree ("template_id");
  CREATE UNIQUE INDEX "licenses_license_key_idx" ON "licenses" USING btree ("license_key");
  CREATE INDEX "licenses_status_idx" ON "licenses" USING btree ("status");
  CREATE INDEX "licenses_order_idx" ON "licenses" USING btree ("order_id");
  CREATE INDEX "licenses_granted_by_idx" ON "licenses" USING btree ("granted_by_id");
  CREATE INDEX "licenses_updated_at_idx" ON "licenses" USING btree ("updated_at");
  CREATE INDEX "licenses_created_at_idx" ON "licenses" USING btree ("created_at");
  CREATE INDEX "template_usages_template_idx" ON "template_usages" USING btree ("template_id");
  CREATE INDEX "template_usages_designer_team_idx" ON "template_usages" USING btree ("designer_team_id");
  CREATE INDEX "template_usages_invitation_idx" ON "template_usages" USING btree ("invitation_id");
  CREATE INDEX "template_usages_team_idx" ON "template_usages" USING btree ("team_id");
  CREATE INDEX "template_usages_via_idx" ON "template_usages" USING btree ("via");
  CREATE INDEX "template_usages_updated_at_idx" ON "template_usages" USING btree ("updated_at");
  CREATE INDEX "template_usages_created_at_idx" ON "template_usages" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_subscriptions_fk" FOREIGN KEY ("subscriptions_id") REFERENCES "public"."subscriptions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_orders_fk" FOREIGN KEY ("orders_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_licenses_fk" FOREIGN KEY ("licenses_id") REFERENCES "public"."licenses"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_template_usages_fk" FOREIGN KEY ("template_usages_id") REFERENCES "public"."template_usages"("id") ON DELETE cascade ON UPDATE no action;
  CREATE UNIQUE INDEX "plans_slug_idx" ON "plans" USING btree ("slug");
  CREATE INDEX "_plans_v_version_version_slug_idx" ON "_plans_v" USING btree ("version_slug");
  CREATE INDEX "payload_locked_documents_rels_subscriptions_id_idx" ON "payload_locked_documents_rels" USING btree ("subscriptions_id");
  CREATE INDEX "payload_locked_documents_rels_orders_id_idx" ON "payload_locked_documents_rels" USING btree ("orders_id");
  CREATE INDEX "payload_locked_documents_rels_licenses_id_idx" ON "payload_locked_documents_rels" USING btree ("licenses_id");
  CREATE INDEX "payload_locked_documents_rels_template_usages_id_idx" ON "payload_locked_documents_rels" USING btree ("template_usages_id");
  ALTER TABLE "plans" DROP COLUMN "features";
  ALTER TABLE "_plans_v" DROP COLUMN "version_features";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "plans_marketing_features" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_plans_v_version_marketing_features" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "subscriptions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "orders" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "licenses" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "template_usages" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "plans_marketing_features" CASCADE;
  DROP TABLE "_plans_v_version_marketing_features" CASCADE;
  DROP TABLE "subscriptions" CASCADE;
  DROP TABLE "orders" CASCADE;
  DROP TABLE "licenses" CASCADE;
  DROP TABLE "template_usages" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_subscriptions_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_orders_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_licenses_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_template_usages_fk";
  
  DROP INDEX "plans_slug_idx";
  DROP INDEX "_plans_v_version_version_slug_idx";
  DROP INDEX "payload_locked_documents_rels_subscriptions_id_idx";
  DROP INDEX "payload_locked_documents_rels_orders_id_idx";
  DROP INDEX "payload_locked_documents_rels_licenses_id_idx";
  DROP INDEX "payload_locked_documents_rels_template_usages_id_idx";
  ALTER TABLE "plans" ALTER COLUMN "price_cents" DROP DEFAULT;
  ALTER TABLE "plans" ALTER COLUMN "currency" DROP DEFAULT;
  ALTER TABLE "_plans_v" ALTER COLUMN "version_price_cents" DROP DEFAULT;
  ALTER TABLE "_plans_v" ALTER COLUMN "version_currency" DROP DEFAULT;
  ALTER TABLE "plans" ADD COLUMN "features" jsonb;
  ALTER TABLE "_plans_v" ADD COLUMN "version_features" jsonb;
  ALTER TABLE "plans" DROP COLUMN "tagline";
  ALTER TABLE "plans" DROP COLUMN "description";
  ALTER TABLE "plans" DROP COLUMN "audience";
  ALTER TABLE "plans" DROP COLUMN "interval";
  ALTER TABLE "plans" DROP COLUMN "features_max_invitations";
  ALTER TABLE "plans" DROP COLUMN "features_max_templates";
  ALTER TABLE "plans" DROP COLUMN "features_storage_mb";
  ALTER TABLE "plans" DROP COLUMN "features_seats";
  ALTER TABLE "plans" DROP COLUMN "features_remove_watermark";
  ALTER TABLE "plans" DROP COLUMN "features_marketplace_access";
  ALTER TABLE "plans" DROP COLUMN "features_can_sell_templates";
  ALTER TABLE "plans" DROP COLUMN "is_active";
  ALTER TABLE "plans" DROP COLUMN "is_public";
  ALTER TABLE "plans" DROP COLUMN "is_default";
  ALTER TABLE "plans" DROP COLUMN "sort_order";
  ALTER TABLE "plans" DROP COLUMN "badge";
  ALTER TABLE "_plans_v" DROP COLUMN "version_tagline";
  ALTER TABLE "_plans_v" DROP COLUMN "version_description";
  ALTER TABLE "_plans_v" DROP COLUMN "version_audience";
  ALTER TABLE "_plans_v" DROP COLUMN "version_interval";
  ALTER TABLE "_plans_v" DROP COLUMN "version_features_max_invitations";
  ALTER TABLE "_plans_v" DROP COLUMN "version_features_max_templates";
  ALTER TABLE "_plans_v" DROP COLUMN "version_features_storage_mb";
  ALTER TABLE "_plans_v" DROP COLUMN "version_features_seats";
  ALTER TABLE "_plans_v" DROP COLUMN "version_features_remove_watermark";
  ALTER TABLE "_plans_v" DROP COLUMN "version_features_marketplace_access";
  ALTER TABLE "_plans_v" DROP COLUMN "version_features_can_sell_templates";
  ALTER TABLE "_plans_v" DROP COLUMN "version_is_active";
  ALTER TABLE "_plans_v" DROP COLUMN "version_is_public";
  ALTER TABLE "_plans_v" DROP COLUMN "version_is_default";
  ALTER TABLE "_plans_v" DROP COLUMN "version_sort_order";
  ALTER TABLE "_plans_v" DROP COLUMN "version_badge";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "subscriptions_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "orders_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "licenses_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "template_usages_id";
  DROP TYPE "public"."enum_plans_audience";
  DROP TYPE "public"."enum_plans_interval";
  DROP TYPE "public"."enum__plans_v_version_audience";
  DROP TYPE "public"."enum__plans_v_version_interval";
  DROP TYPE "public"."enum_subscriptions_status";
  DROP TYPE "public"."enum_subscriptions_source";
  DROP TYPE "public"."enum_orders_type";
  DROP TYPE "public"."enum_orders_status";
  DROP TYPE "public"."enum_licenses_kind";
  DROP TYPE "public"."enum_licenses_status";
  DROP TYPE "public"."enum_template_usages_via";`)
}
