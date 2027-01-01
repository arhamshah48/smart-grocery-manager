import type { Metadata } from "next";
import { Conversation } from "@/components/assistant/conversation";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { recipeAssistant } from "@/services/assistant/recipe-assistant";
import { requireHousehold } from "@/services/households/household-service";

export const metadata: Metadata = { title: "Ask the Kitchen Assistant" };
/** An answer from the AI can take a while. In seconds. */
export const maxDuration = 60;

export default async function AskPage() {
  const household = await requireHousehold();
  const provider = recipeAssistant()?.provider;
  return (
    <Conversation
      key={household.id}
      householdId={household.id}
      locale={household.locale}
      canKeep={canChangeGroceries(household.role)}
      about={
        provider
          ? `Questions are answered by AI from ${provider}. It is sent your question, your groceries and what you eat, but no people's names and no prices. It can't change anything.`
          : "Answers come from the app's own recipes and your kitchen. AI isn't set up, so it understands simple questions only."
      }
    />
  );
}
