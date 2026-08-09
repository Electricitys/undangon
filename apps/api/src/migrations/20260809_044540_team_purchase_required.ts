import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * A shared team becomes something you buy: `orders.team_name` records the space a
 * `team_create` order asks for, and `teams.origin_order_id` points back at the
 * order that produced it — uniquely, which is what stops a double "Mark paid"
 * from creating two teams for one payment.
 *
 * NOTE: the `ALTER TYPE ... ADD VALUE` below was hand-edited to add
 * `IF NOT EXISTS`, for the same reason as `20260809_001405_team_seats_and_join`:
 * dev runs on `POSTGRES_PUSH`, so the value is usually already there and the
 * generated statement would abort the whole transaction on "already exists".
 * Harmless in production, where it will not exist.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_orders_type" ADD VALUE IF NOT EXISTS 'team_create';
  ALTER TABLE "teams" ADD COLUMN "origin_order_id" integer;
  ALTER TABLE "orders" ADD COLUMN "team_name" varchar;
  ALTER TABLE "teams" ADD CONSTRAINT "teams_origin_order_id_orders_id_fk" FOREIGN KEY ("origin_order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "teams_origin_order_idx" ON "teams" USING btree ("origin_order_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "teams" DROP CONSTRAINT "teams_origin_order_id_orders_id_fk";
  
  ALTER TABLE "orders" ALTER COLUMN "type" SET DATA TYPE text;
  ALTER TABLE "orders" ALTER COLUMN "type" SET DEFAULT 'subscription'::text;
  DROP TYPE "public"."enum_orders_type";
  CREATE TYPE "public"."enum_orders_type" AS ENUM('subscription', 'template_purchase', 'seat_addon');
  ALTER TABLE "orders" ALTER COLUMN "type" SET DEFAULT 'subscription'::"public"."enum_orders_type";
  ALTER TABLE "orders" ALTER COLUMN "type" SET DATA TYPE "public"."enum_orders_type" USING "type"::"public"."enum_orders_type";
  DROP INDEX "teams_origin_order_idx";
  ALTER TABLE "teams" DROP COLUMN "origin_order_id";
  ALTER TABLE "orders" DROP COLUMN "team_name";`)
}
