"use client";

import { useEffect, useState, useTransition } from "react";
import { useWatch } from "react-hook-form";
import { createSplitAction, readBillAction } from "@/app/(dashboard)/expenses/splits/actions";
import { Shelf } from "@/components/layout/page";
import { PhotoPicker } from "@/components/receipts/photo-picker";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { useRequestId } from "@/hooks/use-request-id";
import { attempt } from "@/lib/attempt";
import { formatMoney } from "@/lib/utilities/money";
import { shrinkPhoto } from "@/lib/utilities/shrink-photo";
import { splitEqually } from "@/lib/utilities/split-equally";
import { optionalPrice } from "@/lib/validation/inventory";
import { MAX_RECEIPT_BYTES } from "@/lib/validation/purchases";
import { splitSchema } from "@/lib/validation/splits";

interface SplitFormProps {
  members: { id: string; name: string }[];
  today: string;
  currencyCode: string;
  locale: string;
}

export function SplitForm({ members, today, currencyCode, locale }: SplitFormProps) {
  const request = useRequestId();
  const { form, register, fieldError, onSubmit, isPending, failure } = useActionForm({
    schema: splitSchema,
    defaultValues: { storeName: "", billedOn: today, total: "", people: members.map(({ id }) => id) },
    action: (values) => createSplitAction(request.idFor(values), values),
  });
  const [isReading, startReading] = useTransition();
  const [note, setNote] = useState<string>();
  const [photoError, setPhotoError] = useState<string>();
  const [picture, setPicture] = useState<string>();
  useEffect(() => () => void (picture && URL.revokeObjectURL(picture)), [picture]);

  const read = (file: File) => {
    setPhotoError(undefined);
    setNote(undefined);
    setPicture(file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined);
    startReading(async () => {
      const upload = await shrinkPhoto(file);
      // Checked here too, because the server drops a request this big without an explanation.
      if (upload.size > MAX_RECEIPT_BYTES) {
        setPhotoError("That file is over 4 MB. Take a photo of the bill instead.");
        return;
      }
      const data = new FormData();
      data.set("file", upload, "bill");
      const result = await attempt(() => readBillAction(data));
      if (!result.ok) return setPhotoError(result.message);
      const { storeName, billedOn, total } = result.data;
      // What couldn't be read is left empty, so an earlier bill's answer doesn't stay behind.
      form.setValue("storeName", storeName ?? "");
      form.setValue("billedOn", billedOn ?? "");
      form.setValue("total", total?.toFixed(2) ?? "");
      form.clearErrors();
      const missing = [!total && "the total", !billedOn && "the day"].filter(Boolean).join(" or ");
      setNote(
        missing
          ? `We couldn't read ${missing}. Fill that in below.`
          : "Check the details below against your bill.",
      );
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      <Shelf title="Photo of the bill" description="Optional. You can also type the total yourself.">
        <div className="grid max-w-md grid-cols-1 gap-4">
          <PhotoPicker fileLabel="Bill file" isPending={isReading} onFile={read} />
          <p role="status" className="text-sm empty:hidden">
            {isReading ? "Reading your bill. This takes a few seconds." : note}
          </p>
          <FormError>{photoError}</FormError>
          {picture && (
            <div
              // Scrolls on its own, so it has to be reachable with a keyboard.
              tabIndex={0}
              role="group"
              aria-label="Photo of the bill"
              className="max-h-72 overflow-auto rounded-container border border-border bg-muted"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- It never leaves the browser. */}
              <img src={picture} alt="The bill you chose" className="w-full" />
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            The photo is only used to fill in the details below. We don&apos;t keep it.
          </p>
        </div>
      </Shelf>
      <Shelf title="Bill">
        <div className="grid max-w-md grid-cols-1 gap-5">
          <Field label={`Total in ${currencyCode}`} error={fieldError("total")} hint="With tax and any tip.">
            {(control) => (
              <Input {...control} inputMode="decimal" autoComplete="off" {...register("total")} />
            )}
          </Field>
          <Field label="Store or restaurant" error={fieldError("storeName")}>
            {(control) => <Input {...control} autoComplete="off" {...register("storeName")} />}
          </Field>
          <Field label="Day" error={fieldError("billedOn")}>
            {(control) => <Input {...control} type="date" {...register("billedOn")} />}
          </Field>
        </div>
      </Shelf>
      <Shelf title="Who shares it">
        <div className="grid max-w-md grid-cols-1 gap-5">
          <fieldset aria-describedby="split-people-error">
            <legend className="sr-only">Who shares it</legend>
            <div className="grid gap-2">
              {members.map(({ id, name }) => (
                <label
                  key={id}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-border bg-card px-3 has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground"
                >
                  <input
                    type="checkbox"
                    value={id}
                    {...form.register("people")}
                    defaultChecked
                    className="size-4 shrink-0 accent-primary"
                  />
                  <span className="min-w-0 break-words">{name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div id="split-people-error" className="empty:hidden">
            {fieldError("people") && <FormError>{fieldError("people")}</FormError>}
          </div>
          <EachPays control={form.control} money={(amount) => formatMoney(amount, currencyCode, locale)} />
          <FormError>{failure?.message}</FormError>
          <Button type="submit" isPending={isPending} disabled={isReading} className="justify-self-start">
            Split the bill
          </Button>
        </div>
      </Shelf>
    </form>
  );
}

type Control = ReturnType<
  typeof useActionForm<(typeof splitSchema)["_input"], (typeof splitSchema)["_output"], undefined>
>["form"]["control"];

/** What it comes to, before anything is saved. */
function EachPays({ control, money }: { control: Control; money: (amount: number) => string }) {
  const [typed, people] = useWatch({ control, name: ["total", "people"] });
  const total = optionalPrice.safeParse(typed);
  const shares = total.success && total.data ? splitEqually(total.data, people.length) : [];
  const [most, least] = [shares[0], shares.at(-1)];
  return (
    <p aria-live="polite" className="text-lg empty:hidden">
      {shares.length > 1 && most !== undefined && least !== undefined && (
        <>
          Each pays{" "}
          <strong className="font-semibold figures">
            {most === least ? money(most) : `${money(least)} or ${money(most)}`}
          </strong>
        </>
      )}
    </p>
  );
}
