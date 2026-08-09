"use client";

import { FC, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useCreate, useUpdate } from "@refinedev/core";
import { toast } from "sonner";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import { Form } from "@repo/ui/components/ui/form";
import { FormInput } from "@/components/pages/panel/form-input";
import type { Guest } from "./types";

const guestSchema = z.object({
  name: z.string().trim().min(1, "A guest needs a name."),
  salutation: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  email: z.string().trim().optional(),
  group: z.string().trim().optional(),
  // `number | ""`, not `z.coerce.number()`. `FormInput type="number"` emits an
  // empty string while the box is being cleared, and a coercing schema makes
  // zod's input and output types differ — which propagates into `Control` and
  // breaks every `FormInput` on the form at compile time. Same shape the content
  // form uses for its number fields; normalised on submit.
  seats: z.union([z.number().int().min(1).max(50), z.literal("")]),
});

type GuestFormData = z.infer<typeof guestSchema>;

const EMPTY: GuestFormData = {
  name: "",
  salutation: "",
  phone: "",
  email: "",
  group: "",
  seats: 1,
};

/**
 * Add or edit one guest.
 *
 * Only `name` is required, deliberately. Plenty of guests are invited in person
 * and have no number on file, and a form that insists on a phone number would
 * either block those rows or teach the host to type `-` into every one of them.
 * The composer already hides the WhatsApp button when there is no usable number.
 */
export const GuestFormDialog: FC<{
  invitationId: number | string;
  guest?: Guest | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}> = ({ invitationId, guest, open, onOpenChange, onSaved }) => {
  const { mutateAsync: create, mutation: creating } = useCreate();
  const { mutateAsync: update, mutation: updating } = useUpdate();

  const form = useForm<GuestFormData>({
    resolver: zodResolver(guestSchema),
    defaultValues: EMPTY,
  });

  useEffect(() => {
    if (!open) return;
    form.reset(
      guest
        ? {
            name: guest.name ?? "",
            salutation: guest.salutation ?? "",
            phone: guest.phone ?? "",
            email: guest.email ?? "",
            group: guest.group ?? "",
            seats: guest.seats ?? 1,
          }
        : EMPTY,
    );
  }, [guest, open, form]);

  const handleSubmit = async (form: GuestFormData) => {
    // An emptied seats box means "one", not "zero people invited".
    const values = { ...form, seats: form.seats === "" ? 1 : form.seats };

    try {
      if (guest) {
        await update({ resource: "guests", id: guest.id, values });
      } else {
        // `invitation` is what the API derives the team and the quota from; the
        // code is assigned server-side and is never sent from here.
        await create({
          resource: "guests",
          values: { ...values, invitation: invitationId },
          successNotification: false,
        });
      }

      toast.success(guest ? "Guest updated" : "Guest added", { richColors: true });
      onOpenChange(false);
      onSaved?.();
    } catch (err) {
      // The quota rejection carries the plan's own wording ("does not include a
      // saved guest list…"), which is the upsell. Surfacing a generic message
      // here would throw away the only explanation the user gets.
      toast.error(guest ? "Could not update this guest" : "Could not add this guest", {
        richColors: true,
        description: errorMessage(err),
      });
    }
  };

  const saving = creating.isPending || updating.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{guest ? "Edit guest" : "Add guest"}</DialogTitle>
          <DialogDescription>
            Only a name is required. A phone number lets you send the invitation
            straight to WhatsApp.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="flex flex-col gap-4"
          >
            <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
              <FormInput
                control={form.control}
                type="input"
                name="name"
                label="Name"
                required
                placeholder="Budi Santoso"
              />
              <FormInput
                control={form.control}
                type="input"
                name="salutation"
                label="Salutation"
                placeholder="Bapak / Ibu"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormInput
                control={form.control}
                type="input"
                name="phone"
                label="Phone"
                placeholder="0812 3456 7890"
                helperText="Any format. Used for the WhatsApp link."
              />
              <FormInput
                control={form.control}
                type="input"
                name="email"
                label="Email"
                placeholder="budi@example.com"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
              <FormInput
                control={form.control}
                type="input"
                name="group"
                label="Group"
                placeholder="Keluarga, Kantor, …"
                helperText="Free text, used to filter the list."
              />
              <FormInput
                control={form.control}
                type="number"
                name="seats"
                label="Seats"
                helperText="How many people this covers."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {guest ? "Save changes" : "Add guest"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

/**
 * Pulls the API's own message out of whatever the data provider threw.
 *
 * `@payloadcms/sdk` rejects with a `PayloadSDKError` carrying `message` and
 * `errors` and nothing else — the same constraint documented in
 * `billing/types.ts`. The quota rejections are written to be read by a customer,
 * so passing them through verbatim is the point.
 */
export const errorMessage = (err: unknown): string => {
  const first = (err as { errors?: { message?: string }[] } | null)?.errors?.[0];
  if (first?.message) return first.message;
  if (err instanceof Error && err.message) return err.message;
  return "Please try again.";
};
