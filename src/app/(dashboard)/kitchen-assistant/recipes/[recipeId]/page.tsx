import { Minus, Plus } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Shelf } from "@/components/layout/page";
import { AddToPlan } from "@/components/planner/add-to-plan";
import { DeleteRecipe } from "@/components/recipes/delete-recipe";
import { describeMinutes } from "@/components/recipes/describe-match";
import { DishPicture } from "@/components/recipes/dish-picture";
import { FavouriteButton } from "@/components/recipes/favourite-button";
import { IngredientList } from "@/components/recipes/ingredient-list";
import { AiLabel } from "@/components/recipes/recipe-card";
import { RuleNotes } from "@/components/recipes/rule-notes";
import { AddAllToListButton } from "@/components/shopping/add-to-list-button";
import { Button } from "@/components/ui/button";
import { ALLERGENS, DIFFICULTIES } from "@/constants/ingredients";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { toShoppingAmount } from "@/lib/recipes/amounts";
import type { RecipeMatch } from "@/lib/recipes/match";
import { describeAllergens } from "@/lib/recipes/rules";
import { addDays, todayIn } from "@/lib/utilities/calendar";
import { idSchema } from "@/lib/validation/households";
import { servingsSchema } from "@/lib/validation/recipes";
import { requireHousehold } from "@/services/households/household-service";
import { findRecipeMatch, listFavourites } from "@/services/recipes/recipe-service";
import { listShoppingLists } from "@/services/shopping/shopping-service";

export const metadata: Metadata = { title: "Recipe" };

const MOST_SERVINGS = 24;
const list = new Intl.ListFormat("en", { type: "conjunction" });

export default async function RecipePage({
  params,
  searchParams,
}: PageProps<"/kitchen-assistant/recipes/[recipeId]">) {
  const id = idSchema.safeParse((await params).recipeId);
  if (!id.success) notFound();
  const household = await requireHousehold();
  const [match, lists, favourites] = await Promise.all([
    findRecipeMatch(household.id, id.data, servingsSchema.parse((await searchParams).servings)),
    listShoppingLists(household.id),
    listFavourites(household.id),
  ]);
  if (!match) notFound();
  const { recipe, ingredients, toBuy, rules } = match;
  const canChange = canChangeGroceries(household.role);

  return (
    <>
      <PageHeader
        title={recipe.title}
        description={recipe.summary}
        action={
          canChange && (
            <div className="flex flex-wrap gap-2">
              <FavouriteButton
                householdId={household.id}
                recipeId={recipe.id}
                isFavourite={favourites.has(recipe.id)}
              />
              {rules.conflicts.length === 0 && (
                <AddToPlan
                  householdId={household.id}
                  recipe={{ id: recipe.id, title: recipe.title, mealType: recipe.mealTypes[0]! }}
                  servings={match.servings}
                  days={Array.from({ length: 14 }, (_, day) => addDays(todayIn(household.timezone), day))}
                  locale={household.locale}
                />
              )}
              {toBuy.length > 0 && rules.conflicts.length === 0 && (
                <AddAllToListButton
                  variant="primary"
                  lists={lists}
                  label={`Add ${toBuy.length} to list`}
                  name={`Add ${toBuy.length} to list: ${list.format(toBuy.map(({ name }) => name))}`}
                  items={toBuy.map(({ name, missing }) => ({
                    name,
                    ...(missing && toShoppingAmount(missing)),
                  }))}
                />
              )}
            </div>
          )
        }
      />
      <RuleNotes rules={rules} />
      <div className="mb-7 grid overflow-hidden rounded-container border border-border bg-card sm:grid-cols-[minmax(0,20rem)_1fr]">
        <DishPicture recipe={recipe} className="h-full max-h-56 sm:max-h-none" />
        <Facts match={match} />
      </div>
      {recipe.source === "ai" && (
        <p className="mb-7 max-w-prose text-muted-foreground">
          AI wrote this recipe and nobody has tested it. Use your own judgement for times and amounts, and
          make sure meat, fish and eggs are cooked through.
        </p>
      )}
      <Shelf title="Ingredients" description="Next to what is in your kitchen.">
        <IngredientList ingredients={ingredients} locale={household.locale} />
      </Shelf>
      <Shelf title="Method">
        <ol className="grid max-w-prose gap-4">
          {recipe.steps.map((step, index) => (
            <li key={index} className="grid grid-cols-[1.75rem_1fr]">
              <span className="font-semibold text-primary figures">{index + 1}</span>
              <p>{step}</p>
            </li>
          ))}
        </ol>
      </Shelf>
      <Allergens ingredients={recipe.ingredients} />
      {recipe.source === "ai" && canChange && (
        <Shelf title="Delete">
          <DeleteRecipe recipeId={recipe.id} title={recipe.title} />
        </Shelf>
      )}
    </>
  );
}

function Facts({ match: { recipe, servings } }: { match: RecipeMatch }) {
  const facts = [
    ["Preparation", describeMinutes(recipe.prepMinutes)],
    ["Cooking", recipe.cookMinutes > 0 ? describeMinutes(recipe.cookMinutes) : "None"],
    ["Difficulty", DIFFICULTIES[recipe.difficulty]],
    ["Cuisine", recipe.cuisine],
  ];
  return (
    <dl className="grid grid-cols-2 content-center gap-x-6 gap-y-5 p-5 sm:p-6">
      {facts.map(([name, value]) => (
        <div key={name}>
          <dt className="text-sm text-muted-foreground">{name}</dt>
          <dd className="font-medium">{value}</dd>
        </div>
      ))}
      <div>
        <dt className="text-sm text-muted-foreground">Servings</dt>
        <dd className="flex items-center gap-2">
          <ServingsLink recipeId={recipe.id} servings={servings - 1} label="Fewer servings" icon={Minus} />
          <span className="min-w-6 text-center font-medium figures">{servings}</span>
          <ServingsLink recipeId={recipe.id} servings={servings + 1} label="More servings" icon={Plus} />
        </dd>
      </div>
      <div>
        <dt className="text-sm text-muted-foreground">Source</dt>
        <dd className="font-medium">{recipe.source === "ai" ? <AiLabel /> : "Written for this app"}</dd>
      </div>
    </dl>
  );
}

interface ServingsLinkProps {
  recipeId: string;
  servings: number;
  label: string;
  icon: typeof Plus;
}

function ServingsLink({ recipeId, servings, label, icon: Icon }: ServingsLinkProps) {
  if (servings < 1 || servings > MOST_SERVINGS) {
    return (
      <Button variant="secondary" size="icon" aria-label={label} disabled>
        <Icon aria-hidden />
      </Button>
    );
  }
  return (
    <Button asChild variant="secondary" size="icon">
      <Link
        href={`/kitchen-assistant/recipes/${recipeId}?servings=${servings}` as Route}
        replace
        scroll={false}
        aria-label={label}
      >
        <Icon aria-hidden />
      </Link>
    </Button>
  );
}

function Allergens({ ingredients }: { ingredients: { name: string }[] }) {
  const { has, may, unverified } = describeAllergens(ingredients);
  const names = (keys: (keyof typeof ALLERGENS)[]) =>
    list.format(keys.map((key) => ALLERGENS[key].toLowerCase()));
  return (
    <Shelf title="Allergens" description="Worked out from the ingredients. Nobody tested the dish.">
      <div className="grid max-w-prose gap-2">
        <p>{has.length > 0 ? `Contains ${names(has)}.` : "No common allergen in the ingredients we know."}</p>
        {may.length > 0 && <p>Depending on the brand, it may also contain {names(may)}.</p>}
        {unverified.length > 0 && (
          <p>Read the label on the {list.format(unverified.map((name) => name.toLowerCase()))}.</p>
        )}
      </div>
    </Shelf>
  );
}
