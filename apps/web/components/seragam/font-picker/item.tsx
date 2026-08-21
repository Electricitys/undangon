import { useDisclosure } from "@/components/hooks/use-disclosure";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { cn } from "@repo/ui/lib/utils";
import { fontCategoryOf } from "@repo/editor/fonts";
import { FONT_SOURCE_URL } from "@/components/constants";

/**
 * One row of the font picker: a rendered preview of the family's own name.
 *
 * ## ⚠️ The preview URL comes from the environment, not from a literal
 *
 * This shipped as a hardcoded `http://localhost:3003/api/font/…`, which meant
 * **every preview in the picker 404'd on any deploy** — or was blocked outright as
 * mixed content on an HTTPS page. It read like dead scaffolding and was not: the
 * chain from `editor-config.tsx` → `field-font-picker.tsx` → `font-picker/index.tsx`
 * is live, and this is the render body of every row in the dropdown.
 *
 * `FONT_SOURCE_URL` is the variable that already existed for exactly this
 * (`NEXT_PUBLIC_FONT_SOURCE_URL`, documented in `.env.example` as `…:3003/api`),
 * and until now nothing imported it.
 *
 * **Renders no image when it is unset**, rather than requesting
 * `undefined/font/…`. That is the rule `PAYLOAD_ADMIN_URL` states three lines above
 * it in `constants.ts`: callers must render nothing rather than guess, because a
 * broken link is the same class of defect as the hand-listed footer that shipped
 * `/temrs-of-service`. The skeleton already carries the family name, so an
 * unconfigured picker degrades to a readable list instead of a grid of broken
 * images.
 *
 * ## The category badge is for pinned rows only
 *
 * Every other row sits under its own group header, which already says "Serif".
 * The pinned "Used in this template" section is the one place a row is out of its
 * group, so it carries the category itself. `aria-hidden`: the option's accessible
 * name already ends in the section it belongs to (see `buildFontRows`), and a
 * screen reader repeating the category after it would be noise.
 */
export const FontPickerItem = ({
  item: { label, category },
  pinned = false,
}: {
  item: { label: string; value: string; category?: string };
  /** True while this row is in the pinned "used in this template" section. */
  pinned?: boolean;
}) => {
  const [isLoaded, { open: loaded }] = useDisclosure(false);
  const previewUrl = FONT_SOURCE_URL
    ? `${FONT_SOURCE_URL}/font/${encodeURIComponent(label)}/preview`
    : null;

  return (
    <>
      <picture className="relative h-full min-w-0 flex-1">
        {(!isLoaded || !previewUrl) && (
          <Skeleton className="absolute inset-y-0.5 inset-x-0 flex items-center px-2">
            <span className="truncate opacity-20">{label}</span>
          </Skeleton>
        )}
        {previewUrl && (
          <img
            // Encoded: a family name is display text and carries spaces ("Open
            // Sans"), which a bare template string would put in the path verbatim.
            src={previewUrl}
            alt={label}
            onLoad={() => loaded()}
            className={cn(
              "object-cover object-left w-full h-[80%]",
              isLoaded ? "opacity-100" : "opacity-0",
            )}
          />
        )}
      </picture>
      {pinned && (
        <span
          aria-hidden="true"
          className="shrink-0 text-[10px] leading-none text-muted-foreground"
        >
          {fontCategoryOf(category).label}
        </span>
      )}
    </>
  );
};
