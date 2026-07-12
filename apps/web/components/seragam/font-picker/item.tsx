import { useDisclosure } from "@/components/hooks/use-disclosure";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { cn } from "@repo/ui/lib/utils";

export const FontPickerItem = ({
  item: { label },
}: {
  item: { label: string; value: string };
}) => {
  const [isLoaded, { open: loaded }] = useDisclosure(false);
  return (
    <picture className="object-cover w-full h-full">
      {!isLoaded && (
        <Skeleton className="absolute inset-1 px-2">
          <span className="opacity-20">{label}</span>
        </Skeleton>
      )}
      <img
        src={`http://localhost:3003/api/font/${label}/preview`}
        alt={label}
        onLoad={() => loaded()}
        className={cn(
          "object-cover object-left w-full h-[80%]",
          isLoaded ? "opacity-100" : "opacity-0",
        )}
      />
    </picture>
  );
};
