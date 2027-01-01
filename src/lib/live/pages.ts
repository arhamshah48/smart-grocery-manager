/** What a message can say has changed. The same names are in the database's triggers. */
export const LIVE_AREAS = ["inventory", "shopping", "meals", "recipes", "money", "household"] as const;
export type LiveArea = (typeof LIVE_AREAS)[number];

/**
 * Which pages show each part of the household. Pages where someone is filling something in are
 * left out, so nothing moves under their hands: adding, putting away, cooking, and settings.
 */
const PAGES: Record<LiveArea, RegExp> = {
  inventory:
    /^\/(dashboard|inventory(\/(?!new$|scan$)[^/]+)?|meal-planner|notifications|kitchen-assistant(\/recipes\/[^/]+)?)$/,
  shopping: /^\/(dashboard|meal-planner|notifications|shopping(\/[^/]+)?)$/,
  meals: /^\/(dashboard|meal-planner|notifications)$/,
  recipes: /^\/(dashboard|meal-planner|kitchen-assistant(\/recipes\/[^/]+)?)$/,
  money: /^\/(dashboard|notifications|expenses(\/splits)?)$/,
  household: /^\/(dashboard|household(\/activity)?)$/,
};

export const showsArea = (pathname: string, area: LiveArea): boolean => PAGES[area].test(pathname);

export const readArea = (payload: unknown): LiveArea | undefined =>
  typeof payload === "object" && payload !== null && "area" in payload
    ? LIVE_AREAS.find((area) => area === payload.area)
    : undefined;
