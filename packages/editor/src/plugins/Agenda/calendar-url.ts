import { naiveToEpoch, toCalendarStamp } from "../../datetime/naive-datetime";

/**
 * *Add to calendar*, as a pure function.
 *
 * Extracted rather than left inline in the block's `script` for the same reason
 * `Location/map-urls.ts` is: a serialized script cannot be executed by a headless
 * render, so anything only expressed there is unreachable from a unit test and can only
 * be covered end to end in a browser. The encoding and the date arithmetic are exactly
 * the parts worth testing cheaply, so they live here and the script carries a copy.
 */

/** When a row gives no end time. Two hours is a resepsi. */
export const DEFAULT_DURATION_MINUTES = 120;

export type CalendarEvent = {
  title: string;
  /** A naive content-field date string, e.g. `"2026-11-14T09:00"`. */
  startAt: string;
  /** Optional. Ignored when it is absent, unparseable, or not after the start. */
  endAt?: string;
  place?: string;
  /** The event's UTC offset, not the viewer's. See `datetime/naive-datetime.ts`. */
  utcOffset?: string;
  durationMinutes?: number;
};

/**
 * A Google Calendar `action=TEMPLATE` URL, or `""` when the row has no usable date.
 *
 * **Google Calendar rather than an `.ics` download**, deliberately. A
 * `data:text/calendar` href cannot be top-level navigated in Chrome and opens a blank
 * tab on iOS; a `Blob` plus a programmatic click is no better there. And a well-formed
 * `.ics` needs `UID`, `DTSTAMP` and CRLF line endings — all by string concatenation
 * inside a serialized script. This URL works on Android (the dominant share in this
 * market), on desktop, and on iOS it opens Google Calendar on the web. An Apple
 * Calendar user is the acknowledged gap.
 *
 * Empty rather than a link to the epoch when there is no date: a calendar entry in 1970
 * is worse than no button, and the caller hides the link.
 */
export const googleCalendarUrl = (event: CalendarEvent): string => {
  const start = naiveToEpoch(event.startAt, event.utcOffset);
  if (Number.isNaN(start)) return "";

  const end = event.endAt ? naiveToEpoch(event.endAt, event.utcOffset) : Number.NaN;
  const minutes =
    Number(event.durationMinutes) > 0
      ? Number(event.durationMinutes)
      : DEFAULT_DURATION_MINUTES;

  // A missing, unparseable or backwards end time all mean the same thing: fall back to
  // a duration rather than emitting a zero-length or negative event.
  const finish =
    Number.isNaN(end) || end <= start ? start + minutes * 60_000 : end;

  return (
    "https://calendar.google.com/calendar/render?action=TEMPLATE" +
    "&text=" +
    encodeURIComponent(event.title || "Acara") +
    "&dates=" +
    toCalendarStamp(start) +
    "/" +
    toCalendarStamp(finish) +
    "&location=" +
    encodeURIComponent(event.place || "")
  );
};
