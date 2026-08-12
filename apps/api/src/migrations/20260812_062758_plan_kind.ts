import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * `plans.kind` — which shape of space may hold a plan.
 *
 * Add-only, so the generator ran clean. `audience` is deliberately left in place
 * rather than folded into this: dropping a column beside an added one is exactly
 * what triggers drizzle's interactive "created or renamed?" prompt (docs/ops/
 * migrations.md), and answering it wrong would leave a column typed `individual|team` still
 * holding `customer`/`designer`. The two are also different axes — `audience`
 * groups the pricing page, `kind` is enforced — so there was nothing to fold.
 *
 * **The `UPDATE` is hand-written and load-bearing.** `ADD COLUMN … DEFAULT` fills
 * every existing row with `individual`, which is the safe unknown but the wrong
 * answer for a multi-seat plan. Back-filling from `features_seats > 1` is the
 * *identity transform* of the rule this replaces — `isTeamPlan` was literally
 * `seats > 1` — so nothing a customer could do before this migration becomes
 * impossible after it. Without the back-fill, every seeded multi-seat plan would
 * silently become individual-only and no shared team could be bought at all.
 *
 * Nullable rather than NOT NULL: the column default fills every insert and
 * `planKind()` reads an unset value as `individual` by design, so the constraint
 * would only have bought itself by forcing `kind` into the create-data type at
 * every call site.
 *
 * Two consequences worth knowing before deploying, neither fixable in SQL here:
 *
 * 1. `ensureSeedPlan` never modifies an existing row, so a live `studio` (the old
 *    Rp 149.000/mo designer tier, 5 seats) lands on `kind: 'team'` while a fresh
 *    install seeds the new lineup with no `studio` at all. Retire the live row by
 *    hand — `UPDATE plans SET is_active = false, is_public = false WHERE slug =
 *    'studio'` — rather than reusing the slug for the new team tier.
 * 2. Any customer holding such a plan on a *personal* space keeps it (entitlements
 *    are resolved on read and never re-validated), but cannot **renew**, because a
 *    renewal is a fresh `subscription` order and that now checks the kind. Audit
 *    and migrate them first:
 *
 *      SELECT s.id, s.team_id, t.is_personal, p.slug, p.features_seats
 *      FROM subscriptions s
 *      JOIN teams t ON t.id = s.team_id
 *      JOIN plans p ON p.id = s.plan_id
 *      WHERE s.active_key IS NOT NULL
 *        AND t.is_personal = true
 *        AND COALESCE(p.features_seats, 1) > 1;
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_plans_kind" AS ENUM('individual', 'team');
  ALTER TABLE "plans" ADD COLUMN "kind" "enum_plans_kind" DEFAULT 'individual';
  UPDATE "plans" SET "kind" = 'team' WHERE COALESCE("features_seats", 1) > 1;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "plans" DROP COLUMN "kind";
  DROP TYPE "public"."enum_plans_kind";`)
}
