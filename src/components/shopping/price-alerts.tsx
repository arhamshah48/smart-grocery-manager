"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { addPriceAlertAction, removePriceAlertAction } from "@/app/(dashboard)/shopping/price-alerts/actions";
import { RowList } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { useRunAction } from "@/hooks/use-run-action";
import { checkAlerts } from "@/lib/prices/check-alerts";
import { describePrice } from "@/lib/prices/watch";
import { formatCalendarDate } from "@/lib/utilities/calendar";
import { priceAlertSchema } from "@/lib/validation/prices";
import type { PriceAlert } from "@/services/prices/price-alert-service";

interface PriceAlertsProps {
  householdId: string;
  alerts: PriceAlert[];
  canChange: boolean;
  locale: string;
  today: string;
}

/** Everything that is watched, what it costs now, and a place to add more. */
export function PriceAlerts({ householdId, alerts, canChange, locale, today }: PriceAlertsProps) {
  const router = useRouter();
  const [isLooking, setIsLooking] = useState(false);
  const look = async () => {
    setIsLooking(true);
    try {
      await checkAlerts();
      router.refresh();
    } catch {
      toast.error("We can't get prices right now. We'll look again later.");
    } finally {
      setIsLooking(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5">
      {alerts.length > 0 ? (
        <RowList>
          {alerts.map((alert) => (
            <li key={alert.id} className="flex items-center gap-3 py-3 pr-1.5 pl-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{alert.name}</p>
                <AlertPrice alert={alert} isLooking={isLooking} locale={locale} today={today} />
              </div>
              {canChange && <RemoveAlert alert={alert} />}
            </li>
          ))}
        </RowList>
      ) : (
        <p className="max-w-prose text-muted-foreground">
          {canChange
            ? "Nothing yet. Add something you buy often, and it shows up in your notifications when a store near you sells it for less."
            : "When someone in your household watches a price, it shows up here."}
        </p>
      )}
      {canChange && <AddAlert householdId={householdId} onAdded={look} />}
    </div>
  );
}

function AlertPrice({
  alert: { isChecked, latest, drop },
  isLooking,
  locale,
  today,
}: {
  alert: PriceAlert;
  isLooking: boolean;
  locale: string;
  today: string;
}) {
  if (!latest) {
    const status = isChecked ? "No store has a price for this now" : "No price yet";
    return (
      <p className="text-sm text-muted-foreground">
        {isLooking && !isChecked ? "Looking up the price" : status}
      </p>
    );
  }
  return (
    <>
      <p className="text-sm figures">
        {describePrice(latest, latest.currencyCode, locale)} at {latest.store}
      </p>
      <p className="text-sm break-words text-muted-foreground">{latest.product}</p>
      {drop && (
        <p className="text-sm font-medium text-primary figures">
          {drop.percent}% cheaper since {formatCalendarDate(drop.on, { locale, today })}
        </p>
      )}
    </>
  );
}

function RemoveAlert({ alert }: { alert: PriceAlert }) {
  const { run, isPending, error } = useRunAction();
  return (
    <div className="grid justify-items-end">
      <Button
        variant="ghost"
        isPending={isPending}
        aria-label={`Remove ${alert.name}`}
        onClick={() =>
          run(
            () => removePriceAlertAction(alert.id),
            () => toast.success(`No more alerts for ${alert.name}`),
          )
        }
      >
        Remove
      </Button>
      <FormError>{error}</FormError>
    </div>
  );
}

function AddAlert({ householdId, onAdded }: { householdId: string; onAdded: () => Promise<void> }) {
  const { form, register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: priceAlertSchema,
    defaultValues: { name: "" },
    action: (values: { name: string }) => addPriceAlertAction(householdId, values),
    onSuccess: () => {
      form.reset();
      void onAdded();
    },
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-3">
      <FormError>{failure?.message}</FormError>
      <div className="flex items-end gap-2">
        <Field label="What to watch" error={fieldError("name")} className="flex-1">
          {(control) => <Input {...control} autoComplete="off" {...register("name")} />}
        </Field>
        <Button type="submit" variant="secondary" isPending={isPending} className="mt-6.5 self-start">
          Add alert
        </Button>
      </div>
    </form>
  );
}
