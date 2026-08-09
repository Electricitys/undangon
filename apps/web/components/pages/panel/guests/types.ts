import type { Guest } from "@/components/providers/payload-types";

export type { Guest };

export type RsvpStatus = "pending" | "attending" | "not_attending" | "maybe";

/**
 * Display labels for `guests.rsvp.status`. Hand-mirrored from `RSVP_STATUSES` in
 * `apps/api/src/collections/Guests/code.ts`, the same way `ROLE_OPTIONS` mirrors
 * `users.roles` — the generated `Guest['rsvp']` union keeps the two in step at
 * compile time.
 */
export const RSVP_LABELS: Record<RsvpStatus, string> = {
  pending: "No reply yet",
  attending: "Attending",
  not_attending: "Not attending",
  maybe: "Maybe",
};

export const RSVP_FILTERS: { value: RsvpStatus | "all"; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "attending", label: "Attending" },
  { value: "pending", label: "No reply yet" },
  { value: "maybe", label: "Maybe" },
  { value: "not_attending", label: "Not attending" },
];

export const rsvpStatus = (guest: Guest): RsvpStatus =>
  (guest.rsvp?.status as RsvpStatus | undefined) ?? "pending";

/**
 * The totals a host actually asks for: how many replied, and how many people
 * that adds up to.
 *
 * `attendingHeads` sums `partySize` rather than counting rows, because one guest
 * row can mean a family of five — and the number that matters for catering is
 * people, not invitations.
 */
export type RsvpTotals = {
  total: number;
  attending: number;
  notAttending: number;
  maybe: number;
  pending: number;
  attendingHeads: number;
  checkedIn: number;
  sent: number;
};

export const rsvpTotals = (guests: Guest[]): RsvpTotals => {
  const totals: RsvpTotals = {
    total: guests.length,
    attending: 0,
    notAttending: 0,
    maybe: 0,
    pending: 0,
    attendingHeads: 0,
    checkedIn: 0,
    sent: 0,
  };

  for (const guest of guests) {
    switch (rsvpStatus(guest)) {
      case "attending":
        totals.attending += 1;
        totals.attendingHeads += guest.rsvp?.partySize ?? guest.seats ?? 1;
        break;
      case "not_attending":
        totals.notAttending += 1;
        break;
      case "maybe":
        totals.maybe += 1;
        break;
      default:
        totals.pending += 1;
    }

    if (guest.checkin?.checkedInAt) totals.checkedIn += 1;
    if (guest.delivery?.sentAt) totals.sent += 1;
  }

  return totals;
};

/**
 * One guest per line, `Name, phone, group` — the format a host already has,
 * because it is what a phone's contact list and a wedding spreadsheet both
 * export to.
 *
 * Tolerant on purpose: extra columns are ignored rather than rejected, a line
 * with only a name is valid (plenty of guests are invited in person and have no
 * number on file), and blank lines are skipped. The one thing that fails is a
 * line with no name at all, because a guest with no name cannot be addressed.
 */
export type ParsedGuestLine = {
  name: string;
  phone?: string;
  group?: string;
};

export const parseGuestLines = (
  input: string,
): { guests: ParsedGuestLine[]; skipped: number } => {
  const guests: ParsedGuestLine[] = [];
  let skipped = 0;

  for (const raw of input.split("\n")) {
    const line = raw.trim();
    if (!line) continue;

    // Tab-separated too, so a paste straight out of a spreadsheet works.
    const [name, phone, group] = line.split(/\t|,/).map((part) => part.trim());

    if (!name) {
      skipped += 1;
      continue;
    }

    guests.push({
      name,
      ...(phone && { phone }),
      ...(group && { group }),
    });
  }

  return { guests, skipped };
};
