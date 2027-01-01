import type { RuleCheck } from "@/lib/recipes/rules";

/** What the household's food rules say about a recipe. Nothing when they have nothing to say. */
export function RuleNotes({ rules: { conflicts, unsure } }: { rules: RuleCheck }) {
  if (conflicts.length === 0 && unsure.length === 0) return null;
  return (
    <div className="mb-7 grid gap-3">
      {conflicts.length > 0 && (
        <div role="alert" className="rounded-container bg-expired-tint px-5 py-4 text-expired">
          <p className="font-medium">This doesn&apos;t fit what your household eats.</p>
          <Notes notes={conflicts} />
        </div>
      )}
      {unsure.length > 0 && (
        <div className="rounded-container border border-border bg-card px-5 py-4">
          <p className="font-medium">Check before you cook</p>
          <Notes notes={unsure} />
        </div>
      )}
    </div>
  );
}

const Notes = ({ notes }: { notes: string[] }) => (
  <ul className="mt-1 list-disc pl-5 text-sm">
    {notes.map((note) => (
      <li key={note}>{note}</li>
    ))}
  </ul>
);
