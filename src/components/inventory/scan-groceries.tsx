"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { lookUpBarcodeAction } from "@/app/(dashboard)/inventory/actions";
import { Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { BARCODE_PROBLEMS, parseBarcode } from "@/lib/utilities/barcode";
import type { BarcodeAnswer } from "@/services/barcodes/barcode-service";
import { AddGroceriesForm, type AddGroceriesFormProps } from "./add-groceries-form";
import { BarcodeScanner } from "./barcode-scanner";

type ScanGroceriesProps = Omit<AddGroceriesFormProps, "product" | "scanned" | "onFinished">;

/** Scan, check, add, and straight on to the next thing out of the bag. */
export function ScanGroceries(props: ScanGroceriesProps) {
  const [answer, setAnswer] = useState<BarcodeAnswer>();
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string>();
  /** How the last one was entered, so the next one starts the same way. */
  const [lastWay, setLastWay] = useState<"camera" | "typing">();
  const [isPending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const isBack = !answer && lastWay === "typing";
  useEffect(() => {
    if (isBack) input.current?.focus();
  }, [isBack]);

  const lookUp = (text: string, way: "camera" | "typing", options?: { isUpcE: boolean }) => {
    const parsed = parseBarcode(text, options);
    setLastWay(way);
    if (!parsed.ok) {
      setProblem(BARCODE_PROBLEMS[parsed.problem]);
      return;
    }
    setProblem(undefined);
    startTransition(async () => {
      try {
        const result = await lookUpBarcodeAction({ barcode: parsed.barcode });
        if (result.ok) setAnswer(result.data);
        else setProblem(result.message);
      } catch {
        setProblem("We can't reach the server. Check your connection and try again.");
      }
    });
  };

  if (answer) {
    return (
      <AddGroceriesForm
        key={answer.barcode}
        {...props}
        scanned={answer}
        onFinished={() => {
          setAnswer(undefined);
          setTyped("");
        }}
      />
    );
  }

  return (
    <Shelf title="Barcode" description="The bars on the package.">
      <div className="grid max-w-md gap-6">
        <BarcodeScanner
          startNow={lastWay === "camera"}
          onRead={(text, options) => lookUp(text, "camera", options)}
        />
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!isPending) lookUp(typed, "typing");
          }}
        >
          <div className="flex items-end gap-3">
            <Field label="Or type the number" className="flex-1">
              {(control) => (
                <Input
                  {...control}
                  ref={input}
                  inputMode="numeric"
                  autoComplete="off"
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                />
              )}
            </Field>
            <Button type="submit" variant="secondary" isPending={isPending}>
              Look up
            </Button>
          </div>
        </form>
        <p role="status" className="text-sm text-muted-foreground empty:hidden">
          {isPending && "Looking it up"}
        </p>
        <FormError>{problem}</FormError>
      </div>
    </Shelf>
  );
}
