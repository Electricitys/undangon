import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * The public wishes wall (*Ucapan & Doa*), plus the retirement of the RSVP's
 * private message.
 *
 * **The last statement of `up` is destructive: it drops `guests.rsvp_message`,
 * deleting every private note guests submitted.** Read this before running it
 * against production.
 *
 * The case for deleting rather than migrating the data somewhere: that column was
 * write-only in practice. `GuestRsvpHandler` wrote it and echoed it back to the
 * code-holder, but no panel surface ever rendered it — so no host loses anything
 * they could previously see. Its purpose is now served by the wishes wall, which
 * is public by design and consented to as such. Holding third-party personal data
 * with no remaining purpose is the thing data minimisation forbids, so keeping it
 * "just in case" would be the worse choice, not the safer one.
 *
 * `down` recreates the column but **cannot recover its contents**. If that matters
 * for your deployment, take a dump of `SELECT id, rsvp_message FROM guests WHERE
 * rsvp_message IS NOT NULL` first and decide deliberately.
 *
 * Everything else here is additive: the `wishes` table, `invitations.wishesClosed`
 * (the host's off switch for a page that stays up for years), and the enums.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_wishes_attendance" AS ENUM('unknown', 'attending', 'not_attending', 'maybe');
  CREATE TYPE "public"."enum_wishes_status" AS ENUM('visible', 'hidden');
  CREATE TYPE "public"."enum_wishes_hidden_reason" AS ENUM('host', 'link');
  CREATE TABLE "wishes" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"invitation_id" integer,
  	"team_id" integer,
  	"guest_id" integer,
  	"name" varchar NOT NULL,
  	"message" varchar NOT NULL,
  	"attendance" "enum_wishes_attendance" DEFAULT 'unknown',
  	"status" "enum_wishes_status" DEFAULT 'visible',
  	"hidden_reason" "enum_wishes_hidden_reason",
  	"hidden_at" timestamp(3) with time zone,
  	"hidden_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "invitations" ADD COLUMN "wishes_closed" boolean DEFAULT false;
  ALTER TABLE "_invitations_v" ADD COLUMN "version_wishes_closed" boolean DEFAULT false;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "wishes_id" integer;
  ALTER TABLE "wishes" ADD CONSTRAINT "wishes_invitation_id_invitations_id_fk" FOREIGN KEY ("invitation_id") REFERENCES "public"."invitations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wishes" ADD CONSTRAINT "wishes_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wishes" ADD CONSTRAINT "wishes_guest_id_guests_id_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."guests"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wishes" ADD CONSTRAINT "wishes_hidden_by_id_users_id_fk" FOREIGN KEY ("hidden_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "wishes_invitation_idx" ON "wishes" USING btree ("invitation_id");
  CREATE INDEX "wishes_team_idx" ON "wishes" USING btree ("team_id");
  CREATE INDEX "wishes_guest_idx" ON "wishes" USING btree ("guest_id");
  CREATE INDEX "wishes_status_idx" ON "wishes" USING btree ("status");
  CREATE INDEX "wishes_hidden_by_idx" ON "wishes" USING btree ("hidden_by_id");
  CREATE INDEX "wishes_updated_at_idx" ON "wishes" USING btree ("updated_at");
  CREATE INDEX "wishes_created_at_idx" ON "wishes" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_wishes_fk" FOREIGN KEY ("wishes_id") REFERENCES "public"."wishes"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_wishes_id_idx" ON "payload_locked_documents_rels" USING btree ("wishes_id");
  ALTER TABLE "guests" DROP COLUMN "rsvp_message";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "wishes" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "wishes" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_wishes_fk";
  
  DROP INDEX "payload_locked_documents_rels_wishes_id_idx";
  ALTER TABLE "guests" ADD COLUMN "rsvp_message" varchar;
  ALTER TABLE "invitations" DROP COLUMN "wishes_closed";
  ALTER TABLE "_invitations_v" DROP COLUMN "version_wishes_closed";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "wishes_id";
  DROP TYPE "public"."enum_wishes_attendance";
  DROP TYPE "public"."enum_wishes_status";
  DROP TYPE "public"."enum_wishes_hidden_reason";`)
}
