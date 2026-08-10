"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useCreate } from "@refinedev/core";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import { toast } from "sonner";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { useSpace } from "@/components/providers/space-provider";

/**
 * A pack is authored from a blank page, unlike a block.
 *
 * That asymmetry is the point: a block is *captured* from a design, while a pack
 * has no design of its own — it is a list of blocks and a price. Members are
 * chosen on the edit page, once the row exists to attach them to.
 */
export default function BlockPackCreate() {
  const router = useRouter();
  const { activeTeamId } = useSpace();
  useDocumentTitle("New pack");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const { mutateAsync: create, mutation } = useCreate();

  const submit = async () => {
    if (!title.trim()) return;
    try {
      const created = await create({
        resource: "block-packs",
        values: {
          title: title.trim(),
          ...(description.trim() ? { description: description.trim() } : {}),
          ...(activeTeamId ? { team: activeTeamId } : {}),
        },
        successNotification: false,
        errorNotification: false,
      });
      const pack = created.data as { id: number };
      router.replace(`/blocks/packs/edit/${pack.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create that pack.");
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-6 py-8">
      <Card>
        <CardHeader>
          <CardTitle>New block pack</CardTitle>
          <CardDescription>
            Name it now; choose which of your blocks go in it on the next screen.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="title">Name</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Midnight Garden set"
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Required before you can list it for sale."
            />
          </div>
          <Button onClick={submit} disabled={mutation.isPending || !title.trim()}>
            Create pack
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
