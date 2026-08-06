"use client";

import { FC } from "react";
import { Button } from "@repo/ui/components/ui/button";
import { ImageIcon, XIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { Option } from "./types";

/**
 * Picks an image from the user's media library by URL.
 *
 * Stores the URL rather than a media id, because content-field values are
 * rendered by the headless GrapesJS renderer straight into an `img src` — it has
 * no way to resolve a Payload relationship. Uploading new media stays the
 * media library's job (`/media/create`); this only selects.
 */
export const ImagePicker: FC<{
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  placeholder?: string;
}> = ({ value, options, onChange, placeholder }) => {
  const selected = options.find((o) => o.value === value);

  return (
    <div className="flex items-center gap-2">
      <div className="bg-muted relative size-16 shrink-0 overflow-hidden rounded-md border">
        {value ? (
          // Media lives on the API origin, which is not in the Next image
          // allowlist — plain `img` avoids a config change for a 64px preview.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={value}
            alt={String(selected?.label ?? "Selected image")}
            className="size-full object-cover"
          />
        ) : (
          <div className="text-muted-foreground flex size-full items-center justify-center">
            <ImageIcon className="size-5" />
          </div>
        )}
      </div>

      <div className="flex min-w-0 grow flex-col gap-1">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="justify-start">
              {selected?.label ?? placeholder ?? "Choose an image"}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="max-h-72 overflow-y-auto">
            {options.length === 0 ? (
              <DropdownMenuItem disabled>
                No images in your library yet
              </DropdownMenuItem>
            ) : (
              options.map((option) => (
                <DropdownMenuItem
                  key={option.value}
                  onClick={() => onChange(String(option.value))}
                >
                  {option.label}
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {value && (
          <Button
            variant="ghost"
            size="sm"
            className="w-fit"
            onClick={() => onChange("")}
          >
            <XIcon className="size-3" />
            Clear
          </Button>
        )}
      </div>
    </div>
  );
};
