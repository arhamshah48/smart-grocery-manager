import { factsOf, type IngredientKey } from "@/constants/ingredients";
import { convert } from "@/lib/recipes/amounts";
import { identify } from "@/lib/recipes/identify";
import type { Recipe } from "@/lib/recipes/types";
import { cn } from "@/lib/utilities/cn";

/** Seasoning and liquids that nobody sees in the dish. */
const UNSEEN = new Set<IngredientKey>([
  "salt",
  "black_pepper",
  "water",
  "oil",
  "sugar",
  "stock",
  "chicken_stock",
  "vinegar",
  "baking_powder",
  "baking_soda",
  "garlic",
  "ginger",
  "lemon_juice",
]);
const PIECES = 19;
const GOLDEN_ANGLE = 2.399963;
const round = (value: number) => Math.round(value * 10) / 10;

/** The same dish always gets the same picture. */
function randomFrom(seed: string) {
  let state = 0;
  for (const letter of seed) state = (state * 31 + letter.charCodeAt(0)) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** What there is most of fills the dish, and the rest goes on top. */
function coloursOf({ ingredients }: Pick<Recipe, "ingredients">): [base: string, ...pieces: string[]] {
  const seen = ingredients.flatMap(({ name, quantity, unit, otherQuantity, otherUnit }) => {
    const key = identify(name)?.key;
    if (!key || UNSEEN.has(key)) return [];
    const sizes = [
      { quantity, unit },
      { quantity: otherQuantity, unit: otherUnit },
    ].map((amount) =>
      amount.quantity !== null && amount.unit
        ? (convert({ quantity: amount.quantity, unit: amount.unit }, "g") ??
          convert({ quantity: amount.quantity, unit: amount.unit }, "ml") ??
          amount.quantity * 50)
        : 0,
    );
    return [{ colour: factsOf(key).colour, size: sizes[0] || sizes[1] || 0 }];
  });
  const [base, ...rest] = seen.sort((a, b) => b.size - a.size);
  return [base?.colour ?? "#cdb98a", ...rest.slice(0, 5).map(({ colour }) => colour)];
}

/**
 * The dish from above, drawn in the colours of its own ingredients. A photo would have to be
 * someone else's, or of something else.
 */
export function DishPicture({
  recipe,
  className,
}: {
  recipe: Pick<Recipe, "title" | "vessel" | "ingredients">;
  className?: string;
}) {
  const random = randomFrom(recipe.title);
  const [base, ...colours] = coloursOf(recipe);
  const isGlass = recipe.vessel === "glass";
  const radius = recipe.vessel === "plate" ? 34 : 39;
  const pieces = (colours.length > 0 ? Array.from({ length: PIECES }) : []).map((_, index) => {
    const distance = radius * 0.86 * Math.sqrt((index + 0.5) / PIECES);
    const angle = index * GOLDEN_ANGLE + random() * 0.5;
    return {
      x: round(80 + distance * Math.cos(angle)),
      y: round(50 + distance * Math.sin(angle)),
      size: round(5 + random() * 5.5),
      turn: Math.round(random() * 180),
      isRound: random() > 0.45,
      colour: colours[Math.floor(random() ** 1.5 * colours.length)]!,
    };
  });

  return (
    <svg viewBox="0 0 160 100" aria-hidden className={cn("block w-full bg-accent", className)}>
      {isGlass ? (
        <Glass colours={[base, ...colours]} />
      ) : (
        <>
          <ellipse cx="82" cy="55" rx="47" ry="45" fill="#02402a" opacity="0.13" />
          {recipe.vessel === "pan" && <rect x="118" y="45" width="44" height="10" rx="5" fill="#33413a" />}
          <circle cx="80" cy="50" r="45" fill={recipe.vessel === "pan" ? "#33413a" : "#fffefa"} />
          <circle cx="80" cy="50" r={radius + 1.5} fill={recipe.vessel === "pan" ? "#232d28" : "#e6ebe2"} />
          <circle cx="80" cy="50" r={radius} fill={base} />
          {pieces.map(({ x, y, size, turn, isRound, colour }, index) => (
            <rect
              key={index}
              x={round(x - size / 2)}
              y={round(y - size / 2)}
              width={size}
              height={isRound ? size : round(size * 0.68)}
              rx={isRound ? size / 2 : 1.6}
              transform={`rotate(${turn} ${x} ${y})`}
              fill={colour}
              stroke="#1d2a22"
              strokeOpacity="0.14"
              strokeWidth="0.6"
            />
          ))}
          <path
            d="M52 27a37 37 0 0 1 24-13"
            fill="none"
            stroke="#fff"
            strokeOpacity="0.5"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

function Glass({ colours }: { colours: string[] }) {
  const layers = colours.slice(0, 3);
  const height = 64 / layers.length;
  return (
    <>
      <ellipse cx="80" cy="91" rx="28" ry="4" fill="#02402a" opacity="0.13" />
      <rect x="56" y="10" width="48" height="80" rx="9" fill="#c9ddd2" />
      {layers.map((colour, index) => (
        <rect
          key={colour}
          x="60"
          y={round(22 + index * height)}
          width="40"
          height={round(height)}
          fill={colour}
        />
      ))}
      <rect x="60" y="80" width="40" height="6" rx="3" fill={layers.at(-1)} />
      <rect x="64" y="17" width="3.5" height="62" rx="1.75" fill="#fff" opacity="0.55" />
    </>
  );
}
