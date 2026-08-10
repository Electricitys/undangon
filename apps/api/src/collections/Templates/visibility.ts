/**
 * How reachable a template is — the closed enum behind `templates.visibility`.
 *
 * The enum and both helpers are **shared with blocks** and live in
 * `@/marketplace/visibility`; they are re-exported under their template names so
 * every existing import keeps working and a reader landing on a template file
 * still finds the vocabulary beside the rule that uses it.
 */

export {
  CONTENT_VISIBILITIES as TEMPLATE_VISIBILITIES,
  isVisibilityPublished,
  resolveContentVisibility as resolveTemplateVisibility,
} from '@/marketplace/visibility'

export type { ContentVisibility as TemplateVisibility } from '@/marketplace/visibility'
