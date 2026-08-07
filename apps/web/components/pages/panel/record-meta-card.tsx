"use client";

import { FC, ReactNode } from "react";
import Link from "next/link";
import dayjs from "dayjs";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import type { Team, User } from "@/components/providers/payload-types";

type MetaRow = { label: string; value: ReactNode };

type RecordMetaCardProps = {
  owner?: User | number | string | null;
  team?: Team | number | string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  /** Invitations only: the template this was started from (provenance). */
  sourceTemplate?: { id: number | string; title?: string | null } | null;
};

const named = (value: unknown): string | null => {
  if (!value || typeof value !== "object") return null;
  const record = value as { name?: string | null; username?: string | null };
  return record.name || record.username || null;
};

/**
 * The questions a user asks about a record that aren't editable: who made it,
 * which space it lives in, when it last changed, and — for an invitation — which
 * template it came from. `depth: 1` on the edit query is what makes the
 * relationships resolvable here; a bare id renders as "—" rather than a number,
 * which would be worse than nothing.
 */
export const RecordMetaCard: FC<RecordMetaCardProps> = ({
  owner,
  team,
  createdAt,
  updatedAt,
  sourceTemplate,
}) => {
  const rows: MetaRow[] = [
    { label: "Owner", value: named(owner) ?? "—" },
    { label: "Space", value: named(team) ?? "—" },
    {
      label: "Created",
      value: createdAt ? dayjs(createdAt).format("D MMM YYYY") : "—",
    },
    {
      label: "Last edited",
      value: updatedAt ? `${dayjs(updatedAt).fromNow()}` : "—",
    },
  ];

  if (sourceTemplate) {
    rows.push({
      label: "From template",
      value: (
        <Link
          className="underline underline-offset-2"
          href={`/templates/edit/${sourceTemplate.id}`}
        >
          {sourceTemplate.title || `#${sourceTemplate.id}`}
        </Link>
      ),
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Details</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="flex flex-col gap-2 text-sm">
          {rows.map(({ label, value }) => (
            <div key={label} className="flex items-baseline justify-between gap-4">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="truncate text-right">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
};
