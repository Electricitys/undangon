import type { Invitation, Template } from "@/components/providers/payload-types";

/**
 * Whether a record is live, in the one place that knows where each resource
 * keeps that answer.
 *
 * The two are stored differently for historical reasons — an invitation's flag
 * lives inside its GrapesJS project (`data.state`), a template's in the
 * `visibility` column — and the panel should not have to care. Everything
 * user-facing goes through these.
 */
export type RecordStatus = {
  /** Reachable by an anonymous visitor at the public URL. */
  live: boolean;
  label: string;
  description: string;
  variant: "default" | "secondary" | "outline";
};

export const getInvitationStatus = (
  invitation?: Pick<Invitation, "data"> | null,
): RecordStatus => {
  const live =
    (invitation?.data as { state?: string } | undefined)?.state === "production";

  return live
    ? {
        live,
        label: "Live",
        description: "Anyone with the link can open this invitation.",
        variant: "default",
      }
    : {
        live,
        label: "Draft",
        description: "Only your space can see this. The public link returns 404.",
        variant: "outline",
      };
};

export const getTemplateStatus = (
  template?: Pick<Template, "visibility"> | null,
): RecordStatus => {
  const visibility = template?.visibility ?? "private";

  if (visibility === "public") {
    return {
      live: true,
      label: "Public",
      description: "Listed in the customer catalog and reachable by link.",
      variant: "default",
    };
  }
  if (visibility === "unlisted") {
    return {
      live: true,
      label: "Unlisted",
      description: "Reachable by link, but not listed in the catalog.",
      variant: "secondary",
    };
  }
  return {
    live: false,
    label: "Private",
    description: "Only your space can see this. The public link returns 404.",
    variant: "outline",
  };
};
