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
import { BindableSource } from "./use-content-binding";

/**
 * Picker for binding an element to a data-source value.
 *
 * Two tiers, because the two use cases are genuinely different:
 *
 * - **Content fields** are listed flat at the top. They are the customer-facing
 *   concept, the reserved source has exactly one record, and a designer reaches
 *   for them constantly — so they should not be three submenus deep.
 * - **Every other data source** is offered as source → record → field, matching
 *   the style-binding picker. This is what the panel was missing: it only ever
 *   showed content fields, so a designer could not bind text or an image to any
 *   data source they had built themselves.
 */
export const ContentBindButton: FC<{
  contentFields: ContentFieldDef[];
  sources: BindableSource[];
  boundPath?: string;
  onBindContentField: (fieldName: string) => void;
  onBindPath: (path: string) => void;
  onClear: () => void;
}> = ({
  contentFields,
  sources,
  boundPath,
  onBindContentField,
  onBindPath,
  onClear,
}) => {
  const isBound = !!boundPath;
  const otherSources = sources.filter((s) => !s.isContent);
  const hasAnything = contentFields.length > 0 || otherSources.length > 0;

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

        {contentFields.length > 0 && (
          <>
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
                                    key={field.path}
                                    onClick={() => onBindPath(field.path)}
                                    className={
                                      field.path === boundPath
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
