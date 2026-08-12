import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * The guest list, RSVP, saved message templates and QR check-in.
 *
 * Generated in one piece rather than split by concern. The rule in
 * docs/ops/migrations.md about one concern per migration exists because *dropping*
 * something alongside an add is what triggers drizzle's interactive
 * "created or renamed?" prompts, which hang in any non-interactive context. This
 * change only adds, so the generator ran clean and splitting it would have bought
 * nothing but a second file to keep in order.
 *
 * **Two backfills happen for free, and both are load-bearing.** Postgres fills
 * existing rows when a column is added `WITH DEFAULT`, so every plan that
 * predates this migration lands on `features_max_guests = 0` and
 * `features_guest_checkin = false` — that is, *not included* rather than
 * unlimited. `planEntitlements` reads a null `maxGuests` as unlimited (the same
 * meaning every sibling limit gives it), so without that default the free tier
 * would silently have acquired an uncapped guest list on deploy.
 *
 * Consequence worth knowing before you deploy: the seeded paid tiers are *also*
 * set to 0, because `ensureSeedPlan` deliberately never modifies a plan that
 * already exists — prices and limits belong to the operator once customers are on
 * them. Set `maxGuests` and `guestCheckin` on the live Personal and Studio rows by
 * hand, or their subscribers get the free-tier behaviour.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_invitations_guest_messages_channel" AS ENUM('whatsapp', 'link');
  CREATE TYPE "public"."enum__invitations_v_version_guest_messages_channel" AS ENUM('whatsapp', 'link');
  CREATE TYPE "public"."enum_guests_rsvp_status" AS ENUM('pending', 'attending', 'not_attending', 'maybe');
  CREATE TYPE "public"."enum_guests_delivery_channel" AS ENUM('whatsapp', 'link', 'manual');
  CREATE TABLE "invitations_guest_messages" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"channel" "enum_invitations_guest_messages_channel" DEFAULT 'whatsapp',
  	"body" varchar
  );
  
  CREATE TABLE "_invitations_v_version_guest_messages" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"channel" "enum__invitations_v_version_guest_messages_channel" DEFAULT 'whatsapp',
  	"body" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "guests" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"invitation_id" integer,
  	"team_id" integer,
  	"code" varchar,
  	"name" varchar NOT NULL,
  	"salutation" varchar,
  	"phone" varchar,
  	"email" varchar,
  	"group" varchar,
  	"seats" numeric DEFAULT 1,
  	"rsvp_status" "enum_guests_rsvp_status" DEFAULT 'pending',
  	"rsvp_party_size" numeric,
  	"rsvp_message" varchar,
  	"rsvp_responded_at" timestamp(3) with time zone,
  	"checkin_checked_in_at" timestamp(3) with time zone,
  	"checkin_checked_in_count" numeric,
  	"checkin_checked_in_via" varchar,
  	"delivery_channel" "enum_guests_delivery_channel",
  	"delivery_sent_at" timestamp(3) with time zone,
  	"opened_at" timestamp(3) with time zone,
  	"open_count" numeric DEFAULT 0,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "invitations" ADD COLUMN "checkin_code" varchar;
  ALTER TABLE "_invitations_v" ADD COLUMN "version_checkin_code" varchar;
  ALTER TABLE "plans" ADD COLUMN "features_max_guests" numeric DEFAULT 0;
  ALTER TABLE "plans" ADD COLUMN "features_guest_checkin" boolean DEFAULT false;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "guests_id" integer;
  ALTER TABLE "invitations_guest_messages" ADD CONSTRAINT "invitations_guest_messages_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."invitations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_invitations_v_version_guest_messages" ADD CONSTRAINT "_invitations_v_version_guest_messages_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_invitations_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "guests" ADD CONSTRAINT "guests_invitation_id_invitations_id_fk" FOREIGN KEY ("invitation_id") REFERENCES "public"."invitations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "guests" ADD CONSTRAINT "guests_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "invitations_guest_messages_order_idx" ON "invitations_guest_messages" USING btree ("_order");
  CREATE INDEX "invitations_guest_messages_parent_id_idx" ON "invitations_guest_messages" USING btree ("_parent_id");
  CREATE INDEX "_invitations_v_version_guest_messages_order_idx" ON "_invitations_v_version_guest_messages" USING btree ("_order");
  CREATE INDEX "_invitations_v_version_guest_messages_parent_id_idx" ON "_invitations_v_version_guest_messages" USING btree ("_parent_id");
  CREATE INDEX "guests_invitation_idx" ON "guests" USING btree ("invitation_id");
  CREATE INDEX "guests_team_idx" ON "guests" USING btree ("team_id");
  CREATE UNIQUE INDEX "guests_code_idx" ON "guests" USING btree ("code");
  CREATE INDEX "guests_group_idx" ON "guests" USING btree ("group");
  CREATE INDEX "guests_rsvp_rsvp_status_idx" ON "guests" USING btree ("rsvp_status");
  CREATE INDEX "guests_checkin_checkin_checked_in_at_idx" ON "guests" USING btree ("checkin_checked_in_at");
  CREATE INDEX "guests_updated_at_idx" ON "guests" USING btree ("updated_at");
  CREATE INDEX "guests_created_at_idx" ON "guests" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_guests_fk" FOREIGN KEY ("guests_id") REFERENCES "public"."guests"("id") ON DELETE cascade ON UPDATE no action;
  CREATE UNIQUE INDEX "invitations_checkin_code_idx" ON "invitations" USING btree ("checkin_code");
  CREATE INDEX "_invitations_v_version_version_checkin_code_idx" ON "_invitations_v" USING btree ("version_checkin_code");
  CREATE INDEX "payload_locked_documents_rels_guests_id_idx" ON "payload_locked_documents_rels" USING btree ("guests_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "invitations_guest_messages" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_invitations_v_version_guest_messages" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "guests" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "invitations_guest_messages" CASCADE;
  DROP TABLE "_invitations_v_version_guest_messages" CASCADE;
  DROP TABLE "guests" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_guests_fk";
  
  DROP INDEX "invitations_checkin_code_idx";
  DROP INDEX "_invitations_v_version_version_checkin_code_idx";
  DROP INDEX "payload_locked_documents_rels_guests_id_idx";
  ALTER TABLE "invitations" DROP COLUMN "checkin_code";
  ALTER TABLE "_invitations_v" DROP COLUMN "version_checkin_code";
  ALTER TABLE "plans" DROP COLUMN "features_max_guests";
  ALTER TABLE "plans" DROP COLUMN "features_guest_checkin";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "guests_id";
  DROP TYPE "public"."enum_invitations_guest_messages_channel";
  DROP TYPE "public"."enum__invitations_v_version_guest_messages_channel";
  DROP TYPE "public"."enum_guests_rsvp_status";
  DROP TYPE "public"."enum_guests_delivery_channel";`)
}
