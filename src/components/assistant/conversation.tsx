"use client";

import { ArrowUp } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState, useTransition } from "react";
import { askAction } from "@/app/(dashboard)/kitchen-assistant/actions";
import { RowList } from "@/components/layout/page";
import { RecipeRow } from "@/components/recipes/recipe-card";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/input";
import type { ChatMessage } from "@/lib/validation/recipes";
import type { Answer } from "@/services/assistant/assistant-service";
import { NewRecipeCard } from "./new-recipe-card";

type Turn = { question: string; answer?: Answer; error?: string };

const SUGGESTIONS = [
  "What can I make for dinner?",
  "What uses up food that expires soon?",
  "What can I cook in 20 minutes?",
  "What can I use instead of paneer?",
];
/** How much of the conversation goes along with a question. */
const REMEMBERED_TURNS = 6;

interface ConversationProps {
  householdId: string;
  locale: string;
  /** Whether this person can add recipes to the household. */
  canKeep: boolean;
  /** Who answers, and what they are sent. */
  about: string;
}

/** Questions and answers. They aren't stored, so leaving the page ends the conversation. */
export function Conversation({ householdId, locale, canKeep, about }: ConversationProps) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [isPending, startTransition] = useTransition();
  const latest = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (turns.length > 0) latest.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [turns.length]);

  const ask = (question: string) => {
    const asked = question.trim();
    if (!asked || isPending) return;
    const answered = turns.filter((turn) => turn.answer).slice(-REMEMBERED_TURNS);
    const conversation: ChatMessage[] = [
      ...answered.flatMap(({ question: before, answer }): ChatMessage[] => [
        { from: "person", text: before },
        { from: "assistant", text: answer!.text },
      ]),
      { from: "person", text: asked },
    ];
    const index = turns.length;
    setTurns([...turns, { question: asked }]);
    setText("");
    const finish = (result: Partial<Turn>) =>
      setTurns((before) => before.map((turn, at) => (at === index ? { ...turn, ...result } : turn)));
    startTransition(async () => {
      try {
        const result = await askAction(conversation);
        finish(
          result.ok
            ? { answer: result.data }
            : { error: Object.values(result.fieldErrors ?? {})[0] ?? result.message },
        );
      } catch {
        finish({ error: "We can't reach the server. Check your connection and try again." });
      }
    });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    ask(text);
  };

  return (
    <div className="grid max-w-3xl gap-6">
      {turns.length === 0 ? (
        <div className="grid gap-5 border-t border-border pt-7">
          <h2 className="text-lg">What would you like to cook?</h2>
          <ul className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((suggestion) => (
              <li key={suggestion}>
                <Button variant="secondary" onClick={() => ask(suggestion)}>
                  {suggestion}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <ol aria-live="polite" className="grid gap-8 border-t border-border pt-7">
          {turns.map((turn, index) => (
            <li
              key={index}
              ref={index === turns.length - 1 ? latest : undefined}
              className="grid scroll-mt-24 gap-4"
            >
              <p className="max-w-[85%] animate-rise justify-self-end rounded-container bg-accent px-4 py-2.5 wrap-anywhere text-accent-foreground">
                {turn.question}
              </p>
              {turn.answer ? (
                <AnswerView answer={turn.answer} {...{ householdId, locale, canKeep }} />
              ) : turn.error ? (
                <div role="alert" className="grid justify-items-start gap-3">
                  <p>{turn.error}</p>
                  {index === turns.length - 1 && (
                    <Button variant="secondary" onClick={() => ask(turn.question)}>
                      Ask again
                    </Button>
                  )}
                </div>
              ) : (
                <p className="animate-pulse text-muted-foreground">Looking through the kitchen…</p>
              )}
            </li>
          ))}
        </ol>
      )}
      <form
        onSubmit={submit}
        className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 flex items-end gap-2 rounded-panel glass p-2 lg:bottom-4"
      >
        <TextArea
          aria-label="Your question"
          placeholder="Ask about dinner"
          rows={1}
          value={text}
          maxLength={500}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
          }}
          className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none rounded-container"
        />
        <Button
          type="submit"
          size="icon"
          aria-label="Ask"
          isPending={isPending}
          className="size-11 rounded-full lg:size-11"
        >
          {!isPending && <ArrowUp aria-hidden />}
        </Button>
      </form>
      <p className="text-sm text-muted-foreground">{about}</p>
    </div>
  );
}

function AnswerView({
  answer: { text, recipes, newRecipe, notes, isAi },
  ...rest
}: {
  answer: Answer;
  householdId: string;
  locale: string;
  canKeep: boolean;
}) {
  return (
    <div className="grid animate-rise gap-4">
      <p className="max-w-prose whitespace-pre-line">{text}</p>
      {notes.map((note) => (
        <p
          key={note}
          className="max-w-prose rounded-container border border-border bg-card px-4 py-3 text-sm"
        >
          {note}
        </p>
      ))}
      {recipes.length > 0 && (
        <RowList>
          {recipes.map((match) => (
            <RecipeRow key={match.recipe.id} match={match} />
          ))}
        </RowList>
      )}
      {newRecipe && <NewRecipeCard {...newRecipe} {...rest} />}
      {isAi && <p className="text-sm text-muted-foreground">Written by AI, which can be wrong.</p>}
    </div>
  );
}
