"use client";

import { FC, useState } from "react";
import { useCustomMutation, useList, useInvalidate } from "@refinedev/core";
import { toast } from "sonner";
import dayjs from "dayjs";
import { CheckIcon, CopyIcon, LinkIcon, RefreshCwIcon } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import { Input } from "@repo/ui/components/ui/input";
import { Separator } from "@repo/ui/components/ui/separator";
import { useOrigin } from "@/components/hooks/use-hostname";
import type { User } from "@/components/providers/payload-types";
import { relationLabelOrDash } from "@/components/pages/panel/relation-label";

type JoinRequest = {
  id: number;
  user?: User | number | null;
  status: string;
  createdAt?: string | null;
};

/**
 * The share link, and the queue of people who used it.
 *
 * The link exists because the alternative — typing someone's exact email or
 * username — only works for people who already have an account and who you can
 * spell. A link goes into WhatsApp, which is where teams in this market actually
 * coordinate, and it works for someone who has to register first.
 *
 * Because a link travels, **it grants nothing on its own**: opening it creates a
 * request and the owner approves. That is the consent step the direct-add path
 * has never had, and it is what makes the link safe to paste into a group chat.
 * Regenerating is the revoke: every copy of the old link becomes a 404.
 */
export const JoinLinkCard: FC<{
  teamId: number;
  joinCode: string | null | undefined;
  canManage: boolean;
  seatsLeft: number;
  onMemberAdded?: () => void;
}> = ({ teamId, joinCode, canManage, seatsLeft, onMemberAdded }) => {
  const origin = useOrigin();
  const invalidate = useInvalidate();
  const [copied, setCopied] = useState(false);

  const { mutateAsync: call, mutation } = useCustomMutation();

  const {
    result,
    query: { refetch },
  } = useList<JoinRequest>({
    resource: "team-join-requests",
    pagination: { pageSize: 50 },
    sorters: [{ field: "createdAt", order: "asc" }],
    filters: [
      { field: "team", operator: "eq", value: teamId },
      { field: "status", operator: "eq", value: "pending" },
    ],
    queryOptions: { enabled: canManage },
    meta: { depth: 1 },
  });

  const requests = result?.data ?? [];
  const url = joinCode ? `${origin}/join/${joinCode}` : "";

  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const decide = async (id: number, decision: "approved" | "declined") => {
    try {
      await call({
        method: "patch",
        url: `/teams/join-requests/${id}`,
        values: { decision },
        successNotification: false,
        errorNotification: false,
      });
      toast.success(decision === "approved" ? "Added to the team." : "Request declined.");
      await refetch();
      if (decision === "approved") {
        // The members list lives on the team document, not here.
        invalidate({ resource: "teams", invalidates: ["all"] });
        onMemberAdded?.();
      }
    } catch (err) {
      // A seat rejection arrives with its own message, in the same words the
      // Add-by-email path uses.
      toast.error(err instanceof Error ? err.message : "Could not decide that request.");
    }
  };

  const regenerate = async () => {
    try {
      await call({
        method: "post",
        url: `/teams/${teamId}/join-link/regenerate`,
        values: {},
        successNotification: false,
        errorNotification: false,
      });
      toast.success("New link created. The old one no longer works.");
      invalidate({ resource: "teams", invalidates: ["all"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not regenerate the link.");
    }
  };

  if (!canManage) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LinkIcon className="text-muted-foreground size-4" />
          Invite with a link
        </CardTitle>
        <CardDescription>
          Share this anywhere. Nobody joins until you approve them, so a forwarded
          link cannot let someone in by itself.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
          <Button variant="outline" size="icon" onClick={copy} aria-label="Copy join link">
            {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={regenerate}
            disabled={mutation.isPending}
            aria-label="Create a new link"
            title="Create a new link — the old one stops working"
          >
            <RefreshCwIcon className="size-4" />
          </Button>
        </div>

        {requests.length > 0 && (
          <>
            <Separator />
            <div>
              <p className="text-sm font-medium">
                Waiting for you ({requests.length})
              </p>
              {seatsLeft <= 0 && (
                <p className="mt-1 text-xs text-amber-600 dark:text-amber-500">
                  No seats left — add one before approving, or these will be refused.
                </p>
              )}

              <ul className="mt-3 space-y-2">
                {requests.map((request) => (
                  <li
                    key={request.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {relationLabelOrDash(request.user, ["name", "username", "email"])}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        asked {request.createdAt ? dayjs(request.createdAt).fromNow() : "—"}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={mutation.isPending}
                        onClick={() => decide(request.id, "approved")}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={mutation.isPending}
                        onClick={() => decide(request.id, "declined")}
                      >
                        Decline
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        <p className="text-muted-foreground text-xs">
          People are not emailed — they see the outcome next time they open Undangon,
          so tell them yourself if it matters.
        </p>
      </CardContent>
    </Card>
  );
};
