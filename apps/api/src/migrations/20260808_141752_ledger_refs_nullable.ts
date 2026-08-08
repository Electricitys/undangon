import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "subscriptions" ALTER COLUMN "team_id" DROP NOT NULL;
  ALTER TABLE "subscriptions" ALTER COLUMN "plan_id" DROP NOT NULL;
  ALTER TABLE "orders" ALTER COLUMN "team_id" DROP NOT NULL;
  ALTER TABLE "licenses" ALTER COLUMN "team_id" DROP NOT NULL;
  ALTER TABLE "licenses" ALTER COLUMN "template_id" DROP NOT NULL;
  ALTER TABLE "template_usages" ALTER COLUMN "template_id" DROP NOT NULL;
  ALTER TABLE "template_usages" ALTER COLUMN "team_id" DROP NOT NULL;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "subscriptions" ALTER COLUMN "team_id" SET NOT NULL;
  ALTER TABLE "subscriptions" ALTER COLUMN "plan_id" SET NOT NULL;
  ALTER TABLE "orders" ALTER COLUMN "team_id" SET NOT NULL;
  ALTER TABLE "licenses" ALTER COLUMN "team_id" SET NOT NULL;
  ALTER TABLE "licenses" ALTER COLUMN "template_id" SET NOT NULL;
  ALTER TABLE "template_usages" ALTER COLUMN "template_id" SET NOT NULL;
  ALTER TABLE "template_usages" ALTER COLUMN "team_id" SET NOT NULL;`)
}
