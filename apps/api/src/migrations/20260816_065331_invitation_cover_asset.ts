import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "invitations" ADD COLUMN "cover_asset_id" integer;
  ALTER TABLE "_invitations_v" ADD COLUMN "version_cover_asset_id" integer;
  ALTER TABLE "invitations" ADD CONSTRAINT "invitations_cover_asset_id_media_id_fk" FOREIGN KEY ("cover_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_invitations_v" ADD CONSTRAINT "_invitations_v_version_cover_asset_id_media_id_fk" FOREIGN KEY ("version_cover_asset_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "invitations_cover_asset_idx" ON "invitations" USING btree ("cover_asset_id");
  CREATE INDEX "_invitations_v_version_version_cover_asset_idx" ON "_invitations_v" USING btree ("version_cover_asset_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "invitations" DROP CONSTRAINT "invitations_cover_asset_id_media_id_fk";
  
  ALTER TABLE "_invitations_v" DROP CONSTRAINT "_invitations_v_version_cover_asset_id_media_id_fk";
  
  DROP INDEX "invitations_cover_asset_idx";
  DROP INDEX "_invitations_v_version_version_cover_asset_idx";
  ALTER TABLE "invitations" DROP COLUMN "cover_asset_id";
  ALTER TABLE "_invitations_v" DROP COLUMN "version_cover_asset_id";`)
}
