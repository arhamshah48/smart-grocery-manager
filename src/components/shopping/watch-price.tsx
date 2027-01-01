"use client";

import { BellOff, BellPlus } from "lucide-react";
import { toast } from "sonner";
import { addPriceAlertAction, removePriceAlertAction } from "@/app/(dashboard)/shopping/price-alerts/actions";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { useRunAction } from "@/hooks/use-run-action";
import { checkAlerts } from "@/lib/prices/check-alerts";

interface WatchPriceProps {
  householdId: string;
  name: string;
  /** Set when the household watches it already. */
  alertId?: string;
}

/** Under the prices of something on a list: hear about it when it gets cheaper, or stop that. */
export function WatchPrice({ householdId, name, alertId }: WatchPriceProps) {
  const { run, isPending, error } = useRunAction();
  const Icon = alertId ? BellOff : BellPlus;
  const toggle = () =>
    run(
      () => (alertId ? removePriceAlertAction(alertId) : addPriceAlertAction(householdId, { name })),
      () => {
        toast.success(alertId ? `No more alerts for ${name}` : `We'll tell you when ${name} gets cheaper`);
        // So there is something to compare with tomorrow. The daily look tries again if this fails.
        if (!alertId) void checkAlerts().catch(() => undefined);
      },
    );
  return (
    <div className="grid justify-items-start gap-2">
      <FormError>{error}</FormError>
      <Button variant="secondary" isPending={isPending} onClick={toggle}>
        <Icon aria-hidden className="size-4" />
        {alertId ? "Stop price alerts" : "Tell me when it's cheaper"}
      </Button>
    </div>
  );
}
