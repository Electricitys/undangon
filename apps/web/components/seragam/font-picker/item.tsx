import { useDisclosure } from "@/components/hooks/use-disclosure";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { cn } from "@repo/ui/lib/utils";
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
 */
export const FontPickerItem = ({
  item: { label },
}: {
  item: { label: string; value: string };
}) => {
  const [isLoaded, { open: loaded }] = useDisclosure(false);
  const previewUrl = FONT_SOURCE_URL
    ? `${FONT_SOURCE_URL}/font/${encodeURIComponent(label)}/preview`
    : null;

  return (
    <picture className="object-cover w-full h-full">
      {(!isLoaded || !previewUrl) && (
        <Skeleton className="absolute inset-1 px-2">
          <span className="opacity-20">{label}</span>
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
  );
};
