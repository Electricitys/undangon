"use client";

import { FC, useMemo, useRef, useState } from "react";
import { useCustomMutation, useUpdate } from "@refinedev/core";
import { toast } from "sonner";
import { CopyIcon, MessageCircleIcon, SendIcon } from "lucide-react";
import {
  messageTokens,
  renderMessageTemplate,
  whatsappLink,
  type TokenDef,
} from "@repo/editor/guest-message";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import { Label } from "@repo/ui/components/ui/label";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { Input } from "@repo/ui/components/ui/input";
import { Separator } from "@repo/ui/components/ui/separator";
import { useOrigin } from "@/components/hooks/use-hostname";
import { errorMessage } from "./guest-form-dialog";
import type { Guest } from "./types";

const DEFAULT_TEMPLATE = `Kepada Yth. {{guest.values.greeting}}

Tanpa mengurangi rasa hormat, kami mengundang Anda untuk hadir di acara kami.

Berikut tautan undangan kami:
{{guest.values.link}}

Merupakan suatu kehormatan bagi kami apabila Anda berkenan hadir.`;

/** Used by the free tier, where there is no stored guest and so no `?to=` link. */
const PLAIN_TEMPLATE = DEFAULT_TEMPLATE.replace(
  "{{guest.values.link}}",
  "{{invitation.url}}",
);

const GROUP_LABELS: Record<TokenDef["group"], string> = {
  guest: "Guest",
  content: "Your content",
  invitation: "Invitation",
};

/**
 * The WhatsApp composer.
 *
 * One template, rendered per guest through `@repo/editor/guest-message`. Tokens
 * are the **same paths a designer binds on the canvas** (`{{guest.values.name}}`,
 * `{{content.values.brideName}}`) rather than a friendlier private vocabulary,
 * so there is one thing called "the variable for the guest's name" instead of
 * two that resolve differently. Nobody types them: the picker inserts at the
 * cursor.
 *
 * Sending is a `wa.me` deep link opened on the host's own phone — no gateway, no
 * Meta verification, no per-message cost, and nothing that can get a number
 * banned. The trade is that nothing here is a delivery receipt: `delivery.sentAt`
 * records that the *host* opened the message, which is the most this design can
 * honestly claim.
 */
export const MessageComposer: FC<{
  invitationId: number | string;
  slug?: string | null;
  title?: string | null;
  projectData?: unknown;
  /**
   * The customer's answers to the designer's content fields. Passed in rather
   * than read from `projectData`: `contentValues` is the authoritative copy and
   * the project JSON holds only the designer's placeholders, so rendering
   * `{{content.values.brideName}}` from the project would preview the template's
   * stand-in name and every host would think the token was broken.
   */
  contentValues?: Record<string, unknown> | null;
  guests: Guest[];
  /** False on a plan with no saved guest list — the free tier's quick send. */
  canSaveGuests: boolean;
  savedTemplate?: string | null;
  onGuestUpdated?: () => void;
}> = ({
  invitationId,
  slug,
  title,
  projectData,
  contentValues: answers,
  guests,
  canSaveGuests,
  savedTemplate,
  onGuestUpdated,
}) => {
  const origin = useOrigin();
  const [body, setBody] = useState(
    savedTemplate || (canSaveGuests ? DEFAULT_TEMPLATE : PLAIN_TEMPLATE),
  );
  const [quickName, setQuickName] = useState("");
  const [quickPhone, setQuickPhone] = useState("");
  const [cursor, setCursor] = useState<number | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);

  const { mutateAsync: patchInvitation, mutation: saving } = useCustomMutation();
  const { mutateAsync: updateGuest } = useUpdate();

  const tokens = useMemo(() => messageTokens(projectData), [projectData]);
  const invitationUrl = slug && origin ? `${origin}/i/${slug}` : "";

  const contentValues = useMemo(() => answers ?? {}, [answers]);

  const preview = useMemo(() => {
    const sample = guests[0];

    // The free tier previews against whatever name is typed above; the paid tier
    // previews against a real row, because seeing your own guest's name is what
    // catches a broken token before three hundred people do.
    const guestCtx = canSaveGuests
      ? guestContext(sample, origin, slug)
      : {
          name: quickName || "Nama Tamu",
          salutation: "",
          greeting: quickName || "Nama Tamu",
          seats: 1,
          code: "",
          link: invitationUrl,
          rsvpStatus: "pending",
        };

    return renderMessageTemplate(body, {
      guest: guestCtx,
      content: contentValues,
      invitation: { title, url: invitationUrl },
    });
  }, [
    body,
    guests,
    canSaveGuests,
    quickName,
    origin,
    slug,
    invitationUrl,
    title,
    contentValues,
  ]);

  const insert = (path: string) => {
    const token = `{{${path}}}`;
    const el = textarea.current;
    const at = cursor ?? el?.selectionStart ?? body.length;
    const next = `${body.slice(0, at)}${token}${body.slice(at)}`;
    setBody(next);
    setCursor(at + token.length);
    // Put the caret back after the inserted token, or a second insert lands at
    // the start and the host has to re-click into the box every time.
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + token.length, at + token.length);
    });
  };

  const saveTemplate = async () => {
    try {
      await patchInvitation({
        method: "patch",
        url: `/invitations/update-invitation/${invitationId}`,
        values: {
          guestMessages: [{ name: "Undangan utama", channel: "whatsapp", body }],
        },
        successNotification: false,
      });
      toast.success("Message saved", { richColors: true });
    } catch (err) {
      toast.error("Could not save the message", {
        richColors: true,
        description: errorMessage(err),
      });
    }
  };

  const messageFor = (guest: Guest) =>
    renderMessageTemplate(body, {
      guest: guestContext(guest, origin, slug),
      content: contentValues,
      invitation: { title, url: invitationUrl },
    });

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied`, { richColors: true });
    } catch {
      toast.error(`Could not copy the ${what.toLowerCase()}`, { richColors: true });
    }
  };

  /**
   * Records that the host acted, then opens WhatsApp.
   *
   * Deliberately **not** awaited before opening: a popup blocked because a
   * network round-trip happened first is a worse failure than a missing
   * bookkeeping row, and mobile browsers are strict about what counts as a user
   * gesture.
   */
  const send = (guest: Guest) => {
    const text = messageFor(guest);
    const link = whatsappLink(guest.phone, text);

    if (!link) {
      toast.error("No usable phone number", {
        richColors: true,
        description: `Add a number for ${guest.name}, or copy the message instead.`,
      });
      return;
    }

    window.open(link, "_blank", "noopener,noreferrer");

    void updateGuest({
      resource: "guests",
      id: guest.id,
      values: {
        delivery: { channel: "whatsapp", sentAt: new Date().toISOString() },
      },
      successNotification: false,
    })
      .then(() => onGuestUpdated?.())
      .catch(() => undefined);
  };

  const quickSend = () => {
    const text = renderMessageTemplate(body, {
      guest: {
        name: quickName,
        salutation: "",
        greeting: quickName,
        seats: 1,
        code: "",
        link: invitationUrl,
        rsvpStatus: "pending",
      },
      content: contentValues,
      invitation: { title, url: invitationUrl },
    });

    const link = whatsappLink(quickPhone, text);
    if (!link) {
      toast.error("Enter a phone number", { richColors: true });
      return;
    }

    window.open(link, "_blank", "noopener,noreferrer");
    setQuickName("");
    setQuickPhone("");
  };

  const grouped = tokens.reduce<Record<string, TokenDef[]>>((acc, token) => {
    (acc[token.group] ??= []).push(token);
    return acc;
  }, {});

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Message</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="guest-message">Template</Label>
            <Textarea
              id="guest-message"
              ref={textarea}
              rows={10}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
              className="text-sm"
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label>Insert a variable</Label>
            {Object.entries(grouped).map(([group, items]) => (
              <div key={group} className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground">
                  {GROUP_LABELS[group as TokenDef["group"]]}
                </span>
                {items.map((token) => (
                  <Button
                    key={token.path}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => insert(token.path)}
                  >
                    {token.label}
                  </Button>
                ))}
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              A variable with no value renders as nothing — never as{" "}
              <code>{"{{…}}"}</code>.
            </p>
          </div>

          <Separator />

          <div className="flex flex-col gap-2">
            <Label>Preview</Label>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm">
              {preview}
            </pre>
          </div>

          {canSaveGuests && (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={saveTemplate}
                disabled={saving.isPending}
              >
                Save message
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {canSaveGuests ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Send</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {guests.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Add a guest to start sending.
              </p>
            )}
            {guests.map((guest) => (
              <div
                key={guest.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium">{guest.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {guest.phone || "No phone"}
                    {guest.delivery?.sentAt && " · sent"}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      copy(guestLink(guest, origin, slug), "Link")
                    }
                  >
                    <CopyIcon /> Link
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => copy(messageFor(guest), "Message")}
                  >
                    <CopyIcon /> Message
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => send(guest)}
                    disabled={!guest.phone}
                  >
                    <MessageCircleIcon /> WhatsApp
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : (
        <Card data-testid="quick-send">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              Quick send
              <Badge variant="secondary">No limit</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              Type one guest at a time and send. Nothing is stored, so there is no
              cap — and no RSVP tracking. Saving a guest list unlocks per-guest
              links and replies.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                placeholder="Guest name"
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
              />
              <Input
                placeholder="0812 3456 7890"
                value={quickPhone}
                onChange={(e) => setQuickPhone(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={quickSend} disabled={!quickPhone}>
                <SendIcon /> Open WhatsApp
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => copy(preview, "Message")}
              >
                <CopyIcon /> Copy message
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

const guestLink = (
  guest: Guest,
  origin: string,
  slug?: string | null,
): string =>
  origin && slug ? `${origin}/i/${slug}?to=${encodeURIComponent(guest.code ?? "")}` : "";

/**
 * The context one guest renders against.
 *
 * Mirrors `guestRecord` in `@repo/editor/guest-fields`, which builds the same
 * shape for the published page — the composer has to agree with the renderer or
 * a host would proofread one greeting and their guests would read another.
 */
const guestContext = (
  guest: Guest | undefined,
  origin: string,
  slug?: string | null,
): Record<string, unknown> => {
  const name = guest?.name?.trim() ?? "Nama Tamu";
  const salutation = guest?.salutation?.trim() ?? "";

  return {
    name,
    salutation,
    greeting: [salutation, name].filter(Boolean).join(" "),
    seats: guest?.seats ?? 1,
    code: guest?.code ?? "",
    link: guest ? guestLink(guest, origin, slug) : "",
    rsvpStatus: guest?.rsvp?.status ?? "pending",
  };
};
