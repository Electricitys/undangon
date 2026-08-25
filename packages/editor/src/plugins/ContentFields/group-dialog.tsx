"use client";

import { FC, useEffect, useState } from "react";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@repo/ui/components/ui/field";
import { Input } from "@repo/ui/components/ui/input";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { UNGROUPED_CONTENT_GROUP } from "../../content-fields";

/**
 * Rename a section and edit its description — the two pieces of a section that
 * are not "which fields it holds" (a drag) or "where it sits" (the move
 * arrows).
 *
 * One dialog for both because they commit together: the provider's
 * `renameGroup` carries the description in the same schema write, so a rename
 * plus a description edit is one undo step, not two.
 */
export const ContentGroupDialog: FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The section being edited; `null` is the ungrouped bucket ("Details"). */
  group: string | null;
  description: string;
  /** Existing section names, to say when a rename is a merge. */
  groupNames: string[];
  onSubmit: (name: string, description: string) => void;
}> = ({ open, onOpenChange, group, description, groupNames, onSubmit }) => {
  const currentName = group ?? UNGROUPED_CONTENT_GROUP;
  const [name, setName] = useState(currentName);
  const [text, setText] = useState(description);

  // Re-seed on every open, so switching between sections never shows the
  // previous section's values.
  useEffect(() => {
    if (!open) return;
    setName(currentName);
    setText(description);
  }, [open, currentName, description]);

  const trimmed = name.trim();
  const isMerge =
    trimmed !== currentName && groupNames.includes(trimmed) && trimmed !== "";

  const submit = () => {
    if (!trimmed) return;
    onSubmit(trimmed, text.trim());
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit section</DialogTitle>
          <DialogDescription>
            The heading the customer sees over this group of fields — and, in
            the step-by-step form, the step&apos;s title.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="cg-name">Section name</FieldLabel>
            <Input
              id="cg-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  submit();
                }
              }}
            />
            <FieldDescription>
              {isMerge
                ? `A section called “${trimmed}” already exists — renaming onto it merges the two.`
                : "Renaming moves every field in this section under the new heading."}
            </FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="cg-description">Description</FieldLabel>
            <Textarea
              id="cg-description"
              rows={2}
              placeholder="Tell us about the two of you"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <FieldDescription>
              Optional line under the heading; the step-by-step form shows it as
              the step&apos;s subtitle.
            </FieldDescription>
          </Field>
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={!trimmed} onClick={submit}>
            Save section
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
