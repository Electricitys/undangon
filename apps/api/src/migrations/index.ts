import * as migration_20260105_010048 from './20260105_010048';
import * as migration_20260209_120426 from './20260209_120426';
import * as migration_20260619_054023 from './20260619_054023';
import * as migration_20260716_232825 from './20260716_232825';
import * as migration_20260804_080904 from './20260804_080904';
import * as migration_20260805_015423_personal_team_key from './20260805_015423_personal_team_key';
import * as migration_20260805_063923_template_category_invitation_content from './20260805_063923_template_category_invitation_content';
import * as migration_20260806_141318_media_scopes from './20260806_141318_media_scopes';
import * as migration_20260808_111451_billing_plans_subscriptions from './20260808_111451_billing_plans_subscriptions';
import * as migration_20260808_111541_plans_drop_drafts from './20260808_111541_plans_drop_drafts';
import * as migration_20260808_135643_marketplace_listings from './20260808_135643_marketplace_listings';
import * as migration_20260808_141752_ledger_refs_nullable from './20260808_141752_ledger_refs_nullable';
import * as migration_20260809_001405_team_seats_and_join from './20260809_001405_team_seats_and_join';
import * as migration_20260809_044540_team_purchase_required from './20260809_044540_team_purchase_required';
import * as migration_20260809_073142_plan_guest_features from './20260809_073142_plan_guest_features';
import * as migration_20260809_112155_wishes_wall from './20260809_112155_wishes_wall';
import * as migration_20260809_132924_blocks_marketplace from './20260809_132924_blocks_marketplace';
import * as migration_20260809_135935_block_packs from './20260809_135935_block_packs';
import * as migration_20260812_062758_plan_kind from './20260812_062758_plan_kind';
import * as migration_20260812_124649_notifications from './20260812_124649_notifications';
import * as migration_20260812_124844_user_notification_prefs from './20260812_124844_user_notification_prefs';
import * as migration_20260814_073831_wishes_message_nullable from './20260814_073831_wishes_message_nullable';
import * as migration_20260816_065331_invitation_cover_asset from './20260816_065331_invitation_cover_asset';
import * as migration_20260817_005234_media_lottie_animation from './20260817_005234_media_lottie_animation';
import * as migration_20260819_073940_add_content_field_presets from './20260819_073940_add_content_field_presets';
import * as migration_20260819_150825_media_video_kind from './20260819_150825_media_video_kind';

export const migrations = [
  {
    up: migration_20260105_010048.up,
    down: migration_20260105_010048.down,
    name: '20260105_010048',
  },
  {
    up: migration_20260209_120426.up,
    down: migration_20260209_120426.down,
    name: '20260209_120426',
  },
  {
    up: migration_20260619_054023.up,
    down: migration_20260619_054023.down,
    name: '20260619_054023',
  },
  {
    up: migration_20260716_232825.up,
    down: migration_20260716_232825.down,
    name: '20260716_232825',
  },
  {
    up: migration_20260804_080904.up,
    down: migration_20260804_080904.down,
    name: '20260804_080904',
  },
  {
    up: migration_20260805_015423_personal_team_key.up,
    down: migration_20260805_015423_personal_team_key.down,
    name: '20260805_015423_personal_team_key',
  },
  {
    up: migration_20260805_063923_template_category_invitation_content.up,
    down: migration_20260805_063923_template_category_invitation_content.down,
    name: '20260805_063923_template_category_invitation_content',
  },
  {
    up: migration_20260806_141318_media_scopes.up,
    down: migration_20260806_141318_media_scopes.down,
    name: '20260806_141318_media_scopes',
  },
  {
    up: migration_20260808_111451_billing_plans_subscriptions.up,
    down: migration_20260808_111451_billing_plans_subscriptions.down,
    name: '20260808_111451_billing_plans_subscriptions',
  },
  {
    up: migration_20260808_111541_plans_drop_drafts.up,
    down: migration_20260808_111541_plans_drop_drafts.down,
    name: '20260808_111541_plans_drop_drafts',
  },
  {
    up: migration_20260808_135643_marketplace_listings.up,
    down: migration_20260808_135643_marketplace_listings.down,
    name: '20260808_135643_marketplace_listings',
  },
  {
    up: migration_20260808_141752_ledger_refs_nullable.up,
    down: migration_20260808_141752_ledger_refs_nullable.down,
    name: '20260808_141752_ledger_refs_nullable',
  },
  {
    up: migration_20260809_001405_team_seats_and_join.up,
    down: migration_20260809_001405_team_seats_and_join.down,
    name: '20260809_001405_team_seats_and_join',
  },
  {
    up: migration_20260809_044540_team_purchase_required.up,
    down: migration_20260809_044540_team_purchase_required.down,
    name: '20260809_044540_team_purchase_required',
  },
  {
    up: migration_20260809_073142_plan_guest_features.up,
    down: migration_20260809_073142_plan_guest_features.down,
    name: '20260809_073142_plan_guest_features',
  },
  {
    up: migration_20260809_112155_wishes_wall.up,
    down: migration_20260809_112155_wishes_wall.down,
    name: '20260809_112155_wishes_wall',
  },
  {
    up: migration_20260809_132924_blocks_marketplace.up,
    down: migration_20260809_132924_blocks_marketplace.down,
    name: '20260809_132924_blocks_marketplace',
  },
  {
    up: migration_20260809_135935_block_packs.up,
    down: migration_20260809_135935_block_packs.down,
    name: '20260809_135935_block_packs',
  },
  {
    up: migration_20260812_062758_plan_kind.up,
    down: migration_20260812_062758_plan_kind.down,
    name: '20260812_062758_plan_kind',
  },
  {
    up: migration_20260812_124649_notifications.up,
    down: migration_20260812_124649_notifications.down,
    name: '20260812_124649_notifications',
  },
  {
    up: migration_20260812_124844_user_notification_prefs.up,
    down: migration_20260812_124844_user_notification_prefs.down,
    name: '20260812_124844_user_notification_prefs',
  },
  {
    up: migration_20260814_073831_wishes_message_nullable.up,
    down: migration_20260814_073831_wishes_message_nullable.down,
    name: '20260814_073831_wishes_message_nullable',
  },
  {
    up: migration_20260816_065331_invitation_cover_asset.up,
    down: migration_20260816_065331_invitation_cover_asset.down,
    name: '20260816_065331_invitation_cover_asset',
  },
  {
    up: migration_20260817_005234_media_lottie_animation.up,
    down: migration_20260817_005234_media_lottie_animation.down,
    name: '20260817_005234_media_lottie_animation',
  },
  {
    up: migration_20260819_073940_add_content_field_presets.up,
    down: migration_20260819_073940_add_content_field_presets.down,
    name: '20260819_073940_add_content_field_presets',
  },
  {
    up: migration_20260819_150825_media_video_kind.up,
    down: migration_20260819_150825_media_video_kind.down,
    name: '20260819_150825_media_video_kind'
  },
];
