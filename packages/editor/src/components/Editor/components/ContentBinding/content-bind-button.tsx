"use client";

import { FC } from "react";
import { Button } from "@repo/ui/components/ui/button";
import { DatabaseIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { ContentFieldDef } from "../../../../content-fields";
import { BindableSource, RepeatScope } from "./use-content-binding";

/**
 * Picker for binding an element to a data-source value.
 *
 * Three tiers, because the use cases are genuinely different:
 *
 * - **This repeat** comes first, and only when the selection sits inside one.
 *   Its columns resolve against the row being rendered rather than the project,
 *   and when a designer is working inside a repeat that is overwhelmingly what
 *   they mean — putting it below the flat list would make the common case the
 *   one you scroll past.
 * - **Content fields** are listed flat next. They are the customer-facing
 *   concept, the reserved source has exactly one record, and a designer reaches
 *   for them constantly — so they should not be three submenus deep. They stay
 *   offered inside a repeat: a heading above the gallery is a root binding.
 * - **Every other data source** is offered as source → record → field, matching
 *   the style-binding picker. This is what the panel was missing: it only ever
 *   showed content fields, so a designer could not bind text or an image to any
 *   data source they had built themselves.
 */
export const ContentBindButton: FC<{
  contentFields: ContentFieldDef[];
  sources: BindableSource[];
  repeats?: RepeatScope[];
  boundPath?: string;
  /** Identity of the current binding, which `path` alone cannot express. */
  boundKey?: string;
  onBindContentField: (fieldName: string) => void;
  onBindPath: (path: string) => void;
  onBindInRepeat?: (collectionId: string, path: string) => void;
  onClear: () => void;
}> = ({
  contentFields,
  sources,
  repeats = [],
  boundPath,
  boundKey,
  onBindContentField,
  onBindPath,
  onBindInRepeat,
  onClear,
}) => {
  const isBound = !!boundPath || !!boundKey;
  const otherSources = sources.filter((s) => !s.isContent);
  const hasAnything =
    contentFields.length > 0 || otherSources.length > 0 || repeats.length > 0;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={isBound ? "default" : "ghost"}
          size="icon-xs"
          title={isBound ? `Bound to ${boundPath}` : "Bind to a data source"}
        >
          <DatabaseIcon size={14} />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="max-h-96 overflow-y-auto">
        {!hasAnything && (
          <DropdownMenuItem disabled>No data available to bind</DropdownMenuItem>
        )}

        {repeats.map((repeat) => (
          <div key={repeat.collectionId}>
            <DropdownMenuLabel>This repeat · {repeat.label}</DropdownMenuLabel>
            {repeat.fields.length === 0 ? (
              <DropdownMenuItem disabled>
                No columns declared yet
              </DropdownMenuItem>
            ) : (
              repeat.fields.map((field) => (
                <DropdownMenuItem
                  key={field.key}
                  onClick={() =>
                    onBindInRepeat?.(repeat.collectionId, field.path)
                  }
                  className={field.key === boundKey ? "bg-accent" : undefined}
                >
                  <span className="grow">{field.label}</span>
                  <span className="text-muted-foreground font-mono text-xs">
                    {field.name}
                  </span>
                </DropdownMenuItem>
              ))
            )}
          </div>
        ))}

        {contentFields.length > 0 && (
          <>
            {repeats.length > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel>Content fields</DropdownMenuLabel>
            {contentFields.map((field) => (
              <DropdownMenuItem
                key={field.name}
                onClick={() => onBindContentField(field.name)}
              >
                <span className="grow">{field.label}</span>
                <span className="text-muted-foreground font-mono text-xs">
                  {field.name}
                </span>
              </DropdownMenuItem>
            ))}
          </>
        )}

        {otherSources.length > 0 && (
          <>
            {contentFields.length > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel>Data sources</DropdownMenuLabel>
            {otherSources.map((source) => (
              <DropdownMenuSub key={source.id}>
                <DropdownMenuSubTrigger>{source.label}</DropdownMenuSubTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuSubContent className="max-h-80 overflow-y-auto">
                    {source.records.length === 0 ? (
                      <DropdownMenuItem disabled>No records</DropdownMenuItem>
                    ) : (
                      source.records.map((record) => (
                        <DropdownMenuSub key={record.id}>
                          <DropdownMenuSubTrigger>
                            <span className="font-mono text-xs">
                              {record.label}
                            </span>
                          </DropdownMenuSubTrigger>
                          <DropdownMenuPortal>
                            <DropdownMenuSubContent className="max-h-80 overflow-y-auto">
                              {record.fields.length === 0 ? (
                                <DropdownMenuItem disabled>
                                  No fields
                                </DropdownMenuItem>
                              ) : (
                                record.fields.map((field) => (
                                  <DropdownMenuItem
                                    key={field.key}
                                    onClick={() => onBindPath(field.path)}
                                    className={
                                      field.key === boundKey
                                        ? "bg-accent"
                                        : undefined
                                    }
                                  >
                                    {field.label}
                                  </DropdownMenuItem>
                                ))
                              )}
                            </DropdownMenuSubContent>
                          </DropdownMenuPortal>
                        </DropdownMenuSub>
                      ))
                    )}
                  </DropdownMenuSubContent>
                </DropdownMenuPortal>
              </DropdownMenuSub>
            ))}
          </>
        )}

        {isBound && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onClear}>
              Remove binding
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
