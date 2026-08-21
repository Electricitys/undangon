"use client";

import { useEffect, useState } from "react";
import { useEditor } from "@grapesjs/react";
import type { Component, Editor } from "grapesjs";
import { useCreate, useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import { serializeBlock, InvalidFragmentError } from "@repo/editor/blocks";
import { BLOCK_SAVE_REQUEST_EVENT } from "@repo/editor/plugins";
import { stripAffordances } from "@repo/editor/components/Editor/strip-affordances";
import { htmlToBase64 } from "@/components/hooks/html-to-base64";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import { Textarea } from "@repo/ui/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { BLOCK_ROLE_LABELS } from "@/components/constants";
import { useSpace } from "@/components/providers/space-provider";

/**
 * Rasterises the selected section into a WebP data URL for `thumbnailAsset`.
 *
 * A block is the one sellable thing with no page of its own, so this snapshot is
 * the whole shop window — the sidebar tile, the `/blocks` grid, the review queue
 * and the marketplace card all render it, and `blockSubmissionProblems` refuses
 * to list a block that has neither this nor a chosen cover.
 *
 * Returns `undefined` rather than throwing: a block that saves without a picture
 * is a cosmetic problem the designer can fix by opening it and saving again, and
 * a design lost to a canvas quirk is not.
 */
const snapshotOf = async (component: Component): Promise<string | undefined> => {
  const el = component.getEl();
  if (!el) return undefined;

  try {
    return await htmlToBase64(el, {
      // Matches the full-canvas thumbnail in `editor.tsx` — WebP at an explicit
      // 0.8, because this rides to the server base64-encoded inside a JSON body.
      mime: "image/webp",
      quality: 0.8,
      /**
       * The component is selected at this moment by construction (that is how the
       * toolbar button was reached), and GrapesJS marks selection with a class
       * *inside* the canvas iframe. Left alone, the snapshot of a single block is
       * mostly selection outline.
       *
       * ⚠️ It also used to strip **only** those two classes and no attributes at
       * all — so a block whose root is empty was snapshotted with the
       * "Drop into …" label at full opacity, over boxes inflated by the empty-state
       * `min-height`. Shared with `editor.tsx` now, because two hand-written lists
       * gave two different wrong answers.
       */
      onclone: (_document, clone) => stripAffordances(clone),
    });
  } catch {
    return undefined;
  }
};

const slugish = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "block";

/**
 * "Save as block" — the capture half of authoring.
 *
 * Opened by the `block:save-request` event that `packages/editor`'s toolbar
 * button fires. The split is deliberate: the gesture belongs to the editor
 * package, the dialog and the two network calls belong here, and neither has to
 * know how the other works.
 *
 * Two writes rather than one, because a block's slug comes from its title and
 * the fragment's CSS namespace comes from its slug — so the row has to exist
 * before the fragment can be serialized against it. That is also why a failure
 * on the second call leaves an empty block behind rather than losing the design:
 * the designer can retry the save, and `blockSubmissionProblems` refuses to list
 * an empty block in the meantime.
 */
export const SaveBlockDialog = () => {
  const editor = useEditor() as Editor | undefined;
  const { activeTeamId } = useSpace();

  const [component, setComponent] = useState<Component | null>(null);
  const [title, setTitle] = useState("");
  const [role, setRole] = useState("other");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const { mutateAsync: create } = useCreate();
  const { mutateAsync: update } = useCustomMutation();

  useEffect(() => {
    if (!editor) return;
    const onRequest = ({ component: target }: { component: Component }) => {
      setComponent(target);
      setTitle(target.get("name") || target.get("tagName") || "Section");
      setRole("other");
      setDescription("");
    };
    editor.on(BLOCK_SAVE_REQUEST_EVENT, onRequest);
    return () => {
      editor.off(BLOCK_SAVE_REQUEST_EVENT, onRequest);
    };
  }, [editor]);

  const close = () => setComponent(null);

  const submit = async () => {
    if (!editor || !component || !title.trim()) return;
    setSaving(true);
    try {
      const created = await create({
        resource: "blocks",
        values: {
          title: title.trim(),
          role,
          ...(description.trim() ? { description: description.trim() } : {}),
          ...(activeTeamId ? { team: activeTeamId } : {}),
        },
        successNotification: false,
        errorNotification: false,
      });

      const block = created.data as { id: number; slug?: string | null };
      const fragment = serializeBlock(editor, component, {
        namespace: slugish(block.slug || title),
      });
      const thumbnail = await snapshotOf(component);

      await update({
        method: "patch",
        url: `/blocks/update-block/${block.id}`,
        values: {
          content: fragment,
          // Omitted rather than sent empty when the snapshot failed — the
          // endpoint treats an absent key as "leave it alone", and there is
          // nothing here worth overwriting a good thumbnail with.
          ...(thumbnail ? { thumbnailAsset: thumbnail } : {}),
        },
        successNotification: false,
        errorNotification: false,
      });

      toast.success(`Saved “${title.trim()}” to your library.`);
      close();
    } catch (err) {
      if (err instanceof InvalidFragmentError) {
        // The one authoring mistake worth naming precisely: it would have
        // rendered here and broken every published page it was later dropped on.
        toast.error(`This section cannot be saved as a block. ${err.message}`);
      } else {
        // Quota rejections arrive with their own user-facing message.
        toast.error(
          err instanceof Error ? err.message : "Could not save that block.",
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(component)} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Save as block</DialogTitle>
          <DialogDescription>
            Keeps this section — and the styles that belong to it — in your library, ready
            to drop into any invitation.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="block-title">Name</Label>
            <Input
              id="block-title"
              value={title}
              onChange={(ev) => setTitle(ev.target.value)}
              placeholder="Floral cover"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="block-role">Section</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger id="block-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(BLOCK_ROLE_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Groups it in the library, and in the shop if you list it later.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="block-description">Description</Label>
            <Textarea
              id="block-description"
              value={description}
              onChange={(ev) => setDescription(ev.target.value)}
              placeholder="Optional — required before you can list it for sale."
              rows={2}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving || !title.trim()}>
            {saving ? "Saving…" : "Save block"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
