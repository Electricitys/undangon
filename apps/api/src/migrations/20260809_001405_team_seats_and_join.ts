import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'
import { generateJoinCode } from '@/collections/Teams/join-code'

/**
 * NOTE: the `ALTER TYPE ... ADD VALUE` below was hand-edited to add
 * `IF NOT EXISTS`.
 *
 * Dev runs on `POSTGRES_PUSH`, so the enum value is usually already present by the
 * time this migration runs and the generated statement aborts the whole
 * transaction on "already exists". Adding an enum value is idempotent in intent,
 * and unlike a column it cannot be cleanly dropped to retry — so the guard belongs
 * here rather than in a manual reconciliation step. Harmless in production, where
 * the value will not exist.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_team_join_requests_status" AS ENUM('pending', 'approved', 'declined', 'withdrawn');
  ALTER TYPE "public"."enum_orders_type" ADD VALUE IF NOT EXISTS 'seat_addon';
  CREATE TABLE "team_join_requests" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"team_id" integer,
  	"user_id" integer,
  	"request_key" varchar,
  	"status" "enum_team_join_requests_status" DEFAULT 'pending' NOT NULL,
  	"decided_by_id" integer,
  	"decided_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "teams" ADD COLUMN "join_code" varchar;
  ALTER TABLE "teams" ADD COLUMN "seat_grace_until" timestamp(3) with time zone;
  ALTER TABLE "teams" ADD COLUMN "seat_grace_seats" numeric;
  ALTER TABLE "plans" ADD COLUMN "seat_price_cents" numeric;
  ALTER TABLE "orders" ADD COLUMN "quantity" numeric;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "team_join_requests_id" integer;
  ALTER TABLE "team_join_requests" ADD CONSTRAINT "team_join_requests_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "team_join_requests" ADD CONSTRAINT "team_join_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "team_join_requests" ADD CONSTRAINT "team_join_requests_decided_by_id_users_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "team_join_requests_team_idx" ON "team_join_requests" USING btree ("team_id");
  CREATE INDEX "team_join_requests_user_idx" ON "team_join_requests" USING btree ("user_id");
  CREATE UNIQUE INDEX "team_join_requests_request_key_idx" ON "team_join_requests" USING btree ("request_key");
  CREATE INDEX "team_join_requests_status_idx" ON "team_join_requests" USING btree ("status");
  CREATE INDEX "team_join_requests_decided_by_idx" ON "team_join_requests" USING btree ("decided_by_id");
  CREATE INDEX "team_join_requests_updated_at_idx" ON "team_join_requests" USING btree ("updated_at");
  CREATE INDEX "team_join_requests_created_at_idx" ON "team_join_requests" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_team_join_requests_fk" FOREIGN KEY ("team_join_requests_id") REFERENCES "public"."team_join_requests"("id") ON DELETE cascade ON UPDATE no action;
  CREATE UNIQUE INDEX "teams_join_code_idx" ON "teams" USING btree ("join_code");
  CREATE INDEX "payload_locked_documents_rels_team_join_requests_id_idx" ON "payload_locked_documents_rels" USING btree ("team_join_requests_id");`)

  // Back-fill a join code for every existing shared team.
  //
  // The `beforeChange` hook only derives one on write, so without this an existing
  // team has no share link until somebody happens to rename it — and the owner
  // opens the new UI to find a blank where the link should be. Personal spaces are
  // skipped deliberately: a code there would be a link into someone's private
  // workspace. The *code* is still generated in JS so it uses the same generator
  // as the hook, alphabet and all.
  //
  // **Raw SQL, not `payload.find`/`payload.update` — and this is not a style
  // choice.** The Payload query builder emits SQL from *today's* config, so it
  // selects every column `teams` has now, including ones a **later** migration
  // adds (`origin_order_id`, from `20260809_044540_team_purchase_required`). On a
  // database built by dev push those columns already exist and it works; on a
  // fresh database migrating in order they do not, and this backfill fails with
  // `column teams.origin_order_id does not exist` — which broke
  // `pnpm payload migrate` from scratch entirely, while leaving every push-built
  // dev machine green.
  //
  // The rule that follows: **a migration may only touch columns that exist at its
  // own point in the timeline.** Raw SQL naming those columns explicitly is the
  // only form that stays true as the config moves on.
  const { rows } = await db.execute<{ id: number }>(sql`
    SELECT "id" FROM "teams"
    WHERE ("is_personal" IS NULL OR "is_personal" = false) AND "join_code" IS NULL
    LIMIT 1000;
  `)

  for (const row of rows) {
    await db.execute(sql`
      UPDATE "teams" SET "join_code" = ${generateJoinCode()} WHERE "id" = ${row.id};
    `)
  }
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "team_join_requests" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "team_join_requests" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_team_join_requests_fk";
  
  ALTER TABLE "orders" ALTER COLUMN "type" SET DATA TYPE text;
  ALTER TABLE "orders" ALTER COLUMN "type" SET DEFAULT 'subscription'::text;
  DROP TYPE "public"."enum_orders_type";
  CREATE TYPE "public"."enum_orders_type" AS ENUM('subscription', 'template_purchase');
  ALTER TABLE "orders" ALTER COLUMN "type" SET DEFAULT 'subscription'::"public"."enum_orders_type";
  ALTER TABLE "orders" ALTER COLUMN "type" SET DATA TYPE "public"."enum_orders_type" USING "type"::"public"."enum_orders_type";
  DROP INDEX "teams_join_code_idx";
  DROP INDEX "payload_locked_documents_rels_team_join_requests_id_idx";
  ALTER TABLE "teams" DROP COLUMN "join_code";
  ALTER TABLE "teams" DROP COLUMN "seat_grace_until";
  ALTER TABLE "teams" DROP COLUMN "seat_grace_seats";
  ALTER TABLE "plans" DROP COLUMN "seat_price_cents";
  ALTER TABLE "orders" DROP COLUMN "quantity";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "team_join_requests_id";
  DROP TYPE "public"."enum_team_join_requests_status";`)
}
