import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_templates_category" AS ENUM('wedding', 'engagement', 'birthday', 'baby', 'graduation', 'thanksgiving', 'corporate', 'other');
  CREATE TYPE "public"."enum__templates_v_version_category" AS ENUM('wedding', 'engagement', 'birthday', 'baby', 'graduation', 'thanksgiving', 'corporate', 'other');
  ALTER TABLE "templates" ADD COLUMN "category" "enum_templates_category" DEFAULT 'other';
  ALTER TABLE "_templates_v" ADD COLUMN "version_category" "enum__templates_v_version_category" DEFAULT 'other';
  ALTER TABLE "invitations" ADD COLUMN "description" varchar;
  ALTER TABLE "invitations" ADD COLUMN "template_id" integer;
  ALTER TABLE "invitations" ADD COLUMN "content_values" jsonb DEFAULT '{}'::jsonb;
  ALTER TABLE "_invitations_v" ADD COLUMN "version_description" varchar;
  ALTER TABLE "_invitations_v" ADD COLUMN "version_template_id" integer;
  ALTER TABLE "_invitations_v" ADD COLUMN "version_content_values" jsonb DEFAULT '{}'::jsonb;
  ALTER TABLE "invitations" ADD CONSTRAINT "invitations_template_id_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."templates"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_invitations_v" ADD CONSTRAINT "_invitations_v_version_template_id_templates_id_fk" FOREIGN KEY ("version_template_id") REFERENCES "public"."templates"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "templates_category_idx" ON "templates" USING btree ("category");
  CREATE INDEX "_templates_v_version_version_category_idx" ON "_templates_v" USING btree ("version_category");
  CREATE INDEX "invitations_template_idx" ON "invitations" USING btree ("template_id");
  CREATE INDEX "_invitations_v_version_version_template_idx" ON "_invitations_v" USING btree ("version_template_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "invitations" DROP CONSTRAINT "invitations_template_id_templates_id_fk";
  
  ALTER TABLE "_invitations_v" DROP CONSTRAINT "_invitations_v_version_template_id_templates_id_fk";
  
  DROP INDEX "templates_category_idx";
  DROP INDEX "_templates_v_version_version_category_idx";
  DROP INDEX "invitations_template_idx";
  DROP INDEX "_invitations_v_version_version_template_idx";
  ALTER TABLE "templates" DROP COLUMN "category";
  ALTER TABLE "_templates_v" DROP COLUMN "version_category";
  ALTER TABLE "invitations" DROP COLUMN "description";
  ALTER TABLE "invitations" DROP COLUMN "template_id";
  ALTER TABLE "invitations" DROP COLUMN "content_values";
  ALTER TABLE "_invitations_v" DROP COLUMN "version_description";
  ALTER TABLE "_invitations_v" DROP COLUMN "version_template_id";
  ALTER TABLE "_invitations_v" DROP COLUMN "version_content_values";
  DROP TYPE "public"."enum_templates_category";
  DROP TYPE "public"."enum__templates_v_version_category";`)
}
