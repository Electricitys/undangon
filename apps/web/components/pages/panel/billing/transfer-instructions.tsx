"use client";

import { FC, useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { Separator } from "@repo/ui/components/ui/separator";
import { formatPrice } from "@/components/constants";
import { CONTACT_EMAIL } from "@/components/pages/legal/legal-meta";
import type { OrderSummary } from "./types";

/**
 * What to do after asking for an upgrade.
 *
 * There is no payment gateway, so this screen *is* the checkout: the order
 * number is what ties a bank transfer back to an account, and an operator
 * matches it by hand. It deliberately does not invent bank details — those are
 * an operational fact nobody should hardcode here, the same reasoning
 * `legal-meta.ts` applies to the registered entity. Until they are configured,
 * the honest instruction is "contact us with this number".
 */
export const TransferInstructions: FC<{ order: OrderSummary }> = ({ order }) => {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(order.orderNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-muted/40 p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">
          Order number
        </p>
        <div className="flex items-center gap-2">
          <code className="text-base font-semibold">{order.orderNumber}</code>
          <Button size="icon" variant="ghost" onClick={copy} aria-label="Copy order number">
            {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
          </Button>
        </div>
        <Separator className="my-3" />
        <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">
          Amount
        </p>
        <p className="text-base font-semibold">
          {formatPrice(order.amountCents, order.currency)}
        </p>
      </div>

      <ol className="text-sm text-muted-foreground space-y-2 list-decimal pl-5">
        <li>
          Transfer the amount above and put the order number in the transfer
          description.
        </li>
        <li>
          Send your proof of transfer to{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="underline text-foreground">
            {CONTACT_EMAIL}
          </a>
          , quoting the same order number.
        </li>
        <li>
          We activate your plan once the payment is confirmed. Your order stays
          visible below until then.
        </li>
      </ol>

      <p className="text-xs text-muted-foreground">
        Nothing is charged automatically and no card details are stored — every
        upgrade is confirmed by a person.
      </p>
    </div>
  );
};
