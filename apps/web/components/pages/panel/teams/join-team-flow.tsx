"use client";

import { FC, useState } from "react";
import Link from "next/link";
import { useCustom, useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import { CheckCircle2Icon, ClockIcon, UsersRoundIcon } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { Skeleton } from "@repo/ui/components/ui/skeleton";

type JoinPreview = {
  team: { id: number; name: string };
  alreadyMember: boolean;
  requested: boolean;
};

/**
 * The page a shared join link opens.
 *
 * Deliberately says almost nothing about the team — just its name. Whoever is
 * holding this link is not a member yet, and may only be holding it because a
 * group chat forwarded it, so the roster, the plan and the content are all none of
 * their business until the owner approves.
 *
 * Asking is the whole interaction. It is explicit rather than automatic on load,
 * because a link that silently signs you up for something the moment you tap it is
 * exactly what makes people distrust links.
 */
export const JoinTeamFlow: FC<{ code: string }> = ({ code }) => {
  const [sent, setSent] = useState(false);

  const {
    result,
    query: { isLoading, isError },
  } = useCustom<JoinPreview>({
    url: `/teams/join/${code}`,
    method: "get",
    queryOptions: { retry: false },
  });

  const { mutateAsync: ask, mutation } = useCustomMutation();

  const preview = result?.data;

  const request = async () => {
    try {
      await ask({
        method: "post",
        url: `/teams/join/${code}`,
        values: {},
        successNotification: false,
        errorNotification: false,
      });
      setSent(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send that request.");
    }
  };

  return (
    <div className="flex min-h-svh items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : isError || !preview ? (
          <div className="space-y-4 text-center">
            <h1 className="text-2xl font-semibold">This link doesn&apos;t work</h1>
            {/* An expired link and a made-up one are indistinguishable on purpose —
                the endpoint 404s both, so this page cannot confirm a team exists. */}
            <p className="text-muted-foreground">
              It may have been replaced by a newer one. Ask whoever shared it for the
              current link.
            </p>
            <Button asChild variant="outline">
              <Link href="/dashboard">Go to your dashboard</Link>
            </Button>
          </div>
        ) : preview.alreadyMember ? (
          <div className="space-y-4 text-center">
            <CheckCircle2Icon className="text-primary mx-auto size-10" />
            <h1 className="text-2xl font-semibold">
              You are already in {preview.team.name}
            </h1>
            <Button asChild>
              <Link href="/teams">Open your spaces</Link>
            </Button>
          </div>
        ) : sent || preview.requested ? (
          <div className="space-y-4 text-center">
            <ClockIcon className="mx-auto size-10 text-amber-500" />
            <h1 className="text-2xl font-semibold">Request sent</h1>
            <p className="text-muted-foreground">
              The owner of{" "}
              <span className="text-foreground font-medium">{preview.team.name}</span>{" "}
              has to approve you. Nobody is emailed about it, so it is worth telling
              them — you will see the space appear once they do.
            </p>
            <Button asChild variant="outline">
              <Link href="/dashboard">Go to your dashboard</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-6 text-center">
            <UsersRoundIcon className="text-muted-foreground mx-auto size-10" />
            <div>
              <h1 className="text-2xl font-semibold">Join {preview.team.name}?</h1>
              <p className="text-muted-foreground mt-2">
                You will be able to see and work on this space&apos;s invitations once
                the owner approves you.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Button size="lg" disabled={mutation.isPending} onClick={request}>
                {mutation.isPending ? "Sending…" : "Ask to join"}
              </Button>
              <Button asChild variant="ghost">
                <Link href="/dashboard">Not now</Link>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
