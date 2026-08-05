import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "teams" ADD COLUMN "is_personal" boolean DEFAULT false;
  ALTER TABLE "teams" ADD COLUMN "owner_id" integer;
  ALTER TABLE "templates" ADD COLUMN "team_id" integer;
  ALTER TABLE "_templates_v" ADD COLUMN "version_team_id" integer;
  ALTER TABLE "invitations" ADD COLUMN "team_id" integer;
  ALTER TABLE "_invitations_v" ADD COLUMN "version_team_id" integer;
  ALTER TABLE "teams" ADD CONSTRAINT "teams_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "templates" ADD CONSTRAINT "templates_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_templates_v" ADD CONSTRAINT "_templates_v_version_team_id_teams_id_fk" FOREIGN KEY ("version_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "invitations" ADD CONSTRAINT "invitations_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_invitations_v" ADD CONSTRAINT "_invitations_v_version_team_id_teams_id_fk" FOREIGN KEY ("version_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "teams_owner_idx" ON "teams" USING btree ("owner_id");
  CREATE INDEX "templates_team_idx" ON "templates" USING btree ("team_id");
  CREATE INDEX "_templates_v_version_version_team_idx" ON "_templates_v" USING btree ("version_team_id");
  CREATE INDEX "invitations_team_idx" ON "invitations" USING btree ("team_id");
  CREATE INDEX "_invitations_v_version_version_team_idx" ON "_invitations_v" USING btree ("version_team_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "teams" DROP CONSTRAINT "teams_owner_id_users_id_fk";
  
  ALTER TABLE "templates" DROP CONSTRAINT "templates_team_id_teams_id_fk";
  
  ALTER TABLE "_templates_v" DROP CONSTRAINT "_templates_v_version_team_id_teams_id_fk";
  
  ALTER TABLE "invitations" DROP CONSTRAINT "invitations_team_id_teams_id_fk";
  
  ALTER TABLE "_invitations_v" DROP CONSTRAINT "_invitations_v_version_team_id_teams_id_fk";
  
  DROP INDEX "teams_owner_idx";
  DROP INDEX "templates_team_idx";
  DROP INDEX "_templates_v_version_version_team_idx";
  DROP INDEX "invitations_team_idx";
  DROP INDEX "_invitations_v_version_version_team_idx";
  ALTER TABLE "teams" DROP COLUMN "is_personal";
  ALTER TABLE "teams" DROP COLUMN "owner_id";
  ALTER TABLE "templates" DROP COLUMN "team_id";
  ALTER TABLE "_templates_v" DROP COLUMN "version_team_id";
  ALTER TABLE "invitations" DROP COLUMN "team_id";
  ALTER TABLE "_invitations_v" DROP COLUMN "version_team_id";`)
}
