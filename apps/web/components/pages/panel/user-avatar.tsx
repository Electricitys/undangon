"use client";

import { useApiUrl } from "@refinedev/core";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@repo/ui/components/ui/avatar";
import type { Media, User } from "@/components/providers/payload-types";

/**
 * Initials, from whatever the account actually has.
 *
 * Falls through name → username → email rather than assuming `name` is set: it
 * is optional on `users`, and an account created by an operator often has only an
 * email. A blank circle is the one outcome worth avoiding, since it reads as a
 * loading state that never resolves.
 */
const initialsOf = (user: Partial<User>): string => {
  const source = user.name || user.username || user.email || "";
  const words = source
    .trim()
    .split(/[\s@._-]+/)
    .filter(Boolean);
  if (!words.length) return "?";
  return (words[0]![0]! + (words[1]?.[0] ?? "")).toUpperCase();
};

/**
 * A user's avatar, or their initials.
 *
 * The URL is assembled the same way `app-sidebar.tsx` does — `thumbnailURL` is
 * origin-relative because the API deliberately does not set `serverURL` (doing so
 * makes Payload emit absolute upload URLs, which the proxy then doubles up).
 * Deriving the origin from `useApiUrl()` is what keeps that working in both dev
 * and deployed.
 */
export function UserAvatar({
  user,
  className,
}: {
  user: Partial<User> | null | undefined;
  className?: string;
}) {
  const apiUrl = useApiUrl();
  if (!user) return null;

  const asset = user.avatarAsset as Media | undefined;
  const src =
    asset?.thumbnailURL && apiUrl
      ? `${new URL(apiUrl).origin}${asset.thumbnailURL}`
      : undefined;

  return (
    <Avatar className={className}>
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback className="text-xs">{initialsOf(user)}</AvatarFallback>
    </Avatar>
  );
}
