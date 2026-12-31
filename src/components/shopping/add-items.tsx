"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAddToList } from "@/hooks/use-add-to-list";
import { parseShoppingText, withOwnNames } from "@/lib/utilities/shopping-text";

interface AddItemsProps {
  list: { id: string; name: string };
  /** Names this household uses already. */
  products: { name: string }[];
}

/** One field for a whole list, because that is how people say it out loud. */
export function AddItems({ list, products }: AddItemsProps) {
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string>();
  const { add, isPending, error, clearError } = useAddToList();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const items = withOwnNames(parseShoppingText(text), products);
    if (items.length === 0) return setProblem("Enter what to buy.");
    if (items.length > 100) return setProblem("Add up to 100 things at a time.");
    setProblem(undefined);
    add(list, items, () => setText(""));
  };

  return (
    <form onSubmit={submit} noValidate className="max-w-xl">
      <div className="flex items-start gap-2">
        <Field
          label="What do you need?"
          hint="Several at once is fine: milk, eggs, 2 kg apples"
          error={problem ?? error}
          className="flex-1"
        >
          {(control) => (
            <Input
              {...control}
              name="items"
              value={text}
              autoComplete="off"
              autoCapitalize="sentences"
              enterKeyHint="done"
              onChange={(event) => {
                setText(event.target.value);
                setProblem(undefined);
                clearError();
              }}
            />
          )}
        </Field>
        <Button type="submit" variant="secondary" isPending={isPending} className="mt-6.5">
          Add
        </Button>
      </div>
    </form>
  );
}
