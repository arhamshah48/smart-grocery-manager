/**
 * What the app knows about ingredients: other names for them, what they contain, and what can
 * stand in for them. Allergies and diets are worked out from this list and nothing else, so a
 * recipe can't claim to be safe. Something that isn't here is always reported as unknown.
 */
export const ALLERGENS = {
  gluten: "Wheat or gluten",
  milk: "Milk",
  egg: "Eggs",
  peanut: "Peanuts",
  tree_nut: "Tree nuts",
  soy: "Soy",
  sesame: "Sesame",
  mustard: "Mustard",
  fish: "Fish",
  shellfish: "Shellfish and molluscs",
  celery: "Celery",
  sulphites: "Sulphites",
} as const;
export type Allergen = keyof typeof ALLERGENS;

/** Where something comes from, as far as diets care. Plants that no diet here avoids have none. */
type Origin = "meat" | "fish" | "egg" | "dairy" | "honey" | "root" | "fungus" | "many_seeded";

/**
 * Recipes here are vegetarian for everyone: no meat, fish or eggs, whatever a household chose.
 * Facts about those stay in the list below, so they are recognised and refused.
 */
export const DIETS = {
  vegetarian: { label: "Vegetarian", avoids: ["meat", "fish", "egg"], without: ["egg"] },
  /** No roots, which includes onion, garlic, potato, carrot and fresh ginger. */
  jain: {
    label: "Pure Jain",
    avoids: ["meat", "fish", "egg", "honey", "root", "fungus", "many_seeded"],
    without: ["egg"],
  },
  vegan: { label: "Vegan", avoids: ["meat", "fish", "egg", "dairy", "honey"], without: ["milk", "egg"] },
  gluten_free: { label: "Gluten-free", avoids: [], without: ["gluten"] },
  dairy_free: { label: "Dairy-free", avoids: ["dairy"], without: ["milk"] },
} as const satisfies Record<
  string,
  { label: string; avoids: readonly Origin[]; without: readonly Allergen[] }
>;
export type Diet = keyof typeof DIETS;

/** The one thing every household chooses before it sees recipes. */
export const KITCHENS = {
  vegetarian: {
    label: "Vegetarian",
    summary: "No meat, fish or eggs.",
  },
  jain: {
    label: "Pure Jain",
    summary:
      "No meat, fish or eggs, and nothing that grows underground, such as onion, garlic, potato, carrot or fresh ginger. No mushrooms, yeast, eggplant or honey either.",
  },
} as const satisfies Partial<Record<Diet, { label: string; summary: string }>>;
export type Kitchen = keyof typeof KITCHENS;

/** What can come on top of that. */
export const EXTRA_DIETS = ["vegan", "gluten_free", "dairy_free"] as const satisfies readonly Exclude<
  Diet,
  Kitchen
>[];
export type ExtraDiet = (typeof EXTRA_DIETS)[number];

export interface IngredientFacts {
  /** Every name in the singular. The first is the one people see. */
  names: readonly string[];
  /** Always in it. */
  has?: readonly Allergen[];
  /** In some brands, so the package has to be read. */
  may?: readonly Allergen[];
  origin?: Origin;
  /** Some makers use this, as with rennet in cheese, so a diet that avoids it needs a look at the label. */
  mayOrigin?: Origin;
  /** What it is made of, so avoiding pork also avoids bacon. */
  madeFrom?: readonly string[];
  /** Bought ready made, so what is in it differs. Diets can't be promised either. */
  readyMade?: boolean;
  /** For the drawing of the dish. */
  colour: string;
  /** What can take its place, closest first. */
  swaps?: readonly { use: string; note: string }[];
}

const list = <K extends string>(facts: Record<K, IngredientFacts>): Record<K, IngredientFacts> => facts;

export const INGREDIENTS = list({
  // Vegetables
  onion: {
    names: ["onion", "shallot"],
    origin: "root",
    colour: "#d9a5c0",
    swaps: [
      { use: "leek", note: "Milder. Cook it a little less." },
      { use: "cabbage", note: "Shred it finely and fry it until soft. Works without root vegetables." },
    ],
  },
  green_onion: {
    names: ["green onion", "spring onion", "scallion"],
    madeFrom: ["onion"],
    origin: "root",
    colour: "#7fb65a",
    swaps: [{ use: "chives", note: "Add them at the end." }],
  },
  leek: { names: ["leek"], madeFrom: ["onion"], origin: "root", colour: "#b9d58b" },
  garlic: {
    names: ["garlic", "garlic clove"],
    origin: "root",
    colour: "#efe6cf",
    swaps: [
      { use: "garlic_powder", note: "Use a quarter teaspoon for each clove." },
      { use: "asafoetida", note: "A pinch in hot oil. Works without root vegetables." },
    ],
  },
  garlic_powder: { names: ["garlic powder"], madeFrom: ["garlic"], origin: "root", colour: "#efe6cf" },
  ginger: {
    names: ["ginger", "ginger root", "fresh ginger"],
    origin: "root",
    colour: "#e3c37c",
    swaps: [{ use: "dry_ginger", note: "Use a quarter of the amount." }],
  },
  dry_ginger: {
    names: ["dry ginger", "ground ginger", "ginger powder"],
    colour: "#d9b872",
  },
  potato: {
    names: ["potato", "russet potato", "yellow potato"],
    origin: "root",
    colour: "#ecd08a",
    swaps: [
      { use: "sweet_potato", note: "Sweeter, and cooks a little faster." },
      { use: "plantain", note: "Use a green one. Works without root vegetables." },
    ],
  },
  sweet_potato: { names: ["sweet potato", "yam"], origin: "root", colour: "#e58a45" },
  carrot: {
    names: ["carrot"],
    origin: "root",
    colour: "#ee8133",
    swaps: [{ use: "pumpkin", note: "Cooks faster. Works without root vegetables." }],
  },
  beet: { names: ["beet", "beetroot"], origin: "root", colour: "#9b2d58" },
  radish: { names: ["radish", "daikon"], origin: "root", colour: "#e4779b" },
  tomato: {
    names: ["tomato", "cherry tomato", "roma tomato"],
    colour: "#dc4a35",
    swaps: [{ use: "canned_tomatoes", note: "Use about 100 g for each tomato." }],
  },
  canned_tomatoes: {
    names: ["canned tomato", "crushed tomato", "diced tomato", "tomato puree", "passata"],
    madeFrom: ["tomato"],
    colour: "#cf3f2b",
    swaps: [{ use: "tomato", note: "Chop them, and simmer for longer." }],
  },
  tomato_paste: { names: ["tomato paste"], madeFrom: ["tomato"], colour: "#b93422" },
  spinach: {
    names: ["spinach", "baby spinach"],
    colour: "#3f8a45",
    swaps: [{ use: "kale", note: "Cook it a few minutes longer." }],
  },
  kale: { names: ["kale"], colour: "#2f6f42" },
  lettuce: { names: ["lettuce", "romaine", "salad green", "arugula"], colour: "#8cc152" },
  cabbage: { names: ["cabbage", "green cabbage", "napa cabbage"], colour: "#bfd98e" },
  cauliflower: {
    names: ["cauliflower"],
    colour: "#f3ecd6",
    swaps: [{ use: "broccoli", note: "Cooks a little faster." }],
  },
  broccoli: {
    names: ["broccoli"],
    colour: "#4c9a4a",
    swaps: [{ use: "cauliflower", note: "Cooks a little slower." }],
  },
  bell_pepper: {
    names: [
      "bell pepper",
      "red pepper",
      "green pepper",
      "yellow pepper",
      "orange pepper",
      "sweet pepper",
      "capsicum",
    ],
    colour: "#e5533d",
  },
  chili: {
    names: ["chili", "chilli", "green chili", "green chilli", "jalapeno", "chili pepper"],
    colour: "#4fa03e",
    swaps: [{ use: "chili_powder", note: "A quarter teaspoon for each one." }],
  },
  cucumber: { names: ["cucumber", "english cucumber"], colour: "#8fc97a" },
  zucchini: {
    names: ["zucchini", "courgette"],
    colour: "#7fae4f",
    swaps: [{ use: "bottle_gourd", note: "Peel it, and cook it a little longer." }],
  },
  bottle_gourd: {
    names: ["bottle gourd", "lauki", "dudhi"],
    colour: "#b7d79a",
    swaps: [{ use: "zucchini", note: "Cooks faster." }],
  },
  eggplant: { names: ["eggplant", "aubergine", "brinjal"], origin: "many_seeded", colour: "#5b3a6b" },
  okra: { names: ["okra", "bhindi", "lady finger"], colour: "#6fa04a" },
  green_beans: { names: ["green bean", "french bean"], colour: "#5fa24a" },
  peas: { names: ["pea", "green pea", "frozen pea"], colour: "#7dc04f" },
  corn: { names: ["corn", "sweet corn", "corn kernel"], colour: "#f3c73a" },
  celery: { names: ["celery"], has: ["celery"], colour: "#b4d67f" },
  mushroom: { names: ["mushroom", "cremini", "oyster mushroom"], origin: "fungus", colour: "#a98b6d" },
  pumpkin: { names: ["pumpkin", "squash", "butternut squash"], colour: "#eda03b" },
  plantain: { names: ["plantain", "green banana", "raw banana"], colour: "#c8d168" },
  avocado: { names: ["avocado"], colour: "#9cbd55" },
  olives: { names: ["olive", "black olive", "green olive"], may: ["sulphites"], colour: "#4c4a34" },
  // Fruit
  lemon: {
    names: ["lemon"],
    colour: "#f6dc45",
    swaps: [
      { use: "lime", note: "Use the same amount." },
      { use: "lemon_juice", note: "About 45 mL for each lemon." },
    ],
  },
  lime: { names: ["lime"], colour: "#9ccf4a", swaps: [{ use: "lemon", note: "Use the same amount." }] },
  lemon_juice: {
    names: ["lemon juice", "lime juice"],
    madeFrom: ["lemon"],
    may: ["sulphites"],
    colour: "#f6e27a",
  },
  banana: { names: ["banana"], colour: "#f5da66" },
  apple: { names: ["apple"], colour: "#d9534a" },
  mango: { names: ["mango"], colour: "#f5a934" },
  berries: { names: ["berry", "blueberry", "strawberry", "raspberry", "mixed berry"], colour: "#7a4a9e" },
  raisins: { names: ["raisin", "sultana"], may: ["sulphites"], colour: "#5d3a2a" },
  dates: { names: ["date", "medjool date"], may: ["sulphites"], colour: "#6d4226" },
  // Herbs
  cilantro: {
    names: ["cilantro", "coriander leaf", "fresh coriander"],
    colour: "#4f9b45",
    swaps: [{ use: "parsley", note: "Milder." }],
  },
  parsley: {
    names: ["parsley"],
    colour: "#4f9b45",
    swaps: [{ use: "cilantro", note: "Stronger. Use a little less." }],
  },
  mint: { names: ["mint", "mint leaf"], colour: "#55a86b" },
  basil: { names: ["basil", "thai basil"], colour: "#4a9345" },
  chives: { names: ["chive"], madeFrom: ["onion"], origin: "root", colour: "#5fa24a" },
  fenugreek_leaves: {
    names: ["fenugreek leaf", "dried fenugreek leaf", "methi", "methi leaf", "kasuri methi"],
    colour: "#5d8a3c",
  },
  curry_leaves: { names: ["curry leaf"], colour: "#3d7a3c" },
  // Dairy and eggs
  milk: {
    names: ["milk", "whole milk", "skim milk", "2% milk"],
    has: ["milk"],
    origin: "dairy",
    colour: "#fbfaf4",
    swaps: [
      { use: "oat_drink", note: "Use the same amount." },
      { use: "soy_drink", note: "Use the same amount." },
    ],
  },
  yogurt: {
    names: ["yogurt", "yoghurt", "curd", "dahi"],
    has: ["milk"],
    origin: "dairy",
    colour: "#fdfcf6",
    swaps: [{ use: "coconut_yogurt", note: "Use the same amount, unsweetened." }],
  },
  coconut_yogurt: {
    names: ["coconut yogurt"],
    madeFrom: ["coconut"],
    may: ["milk", "soy"],
    readyMade: true,
    colour: "#fdfcf6",
  },
  butter: {
    names: ["butter", "salted butter", "unsalted butter"],
    has: ["milk"],
    origin: "dairy",
    colour: "#f8dc73",
    swaps: [{ use: "oil", note: "Use about three quarters of the amount. Not for baking." }],
  },
  ghee: {
    names: ["ghee", "clarified butter"],
    madeFrom: ["butter"],
    has: ["milk"],
    origin: "dairy",
    colour: "#f3cd55",
    swaps: [
      { use: "butter", note: "Use the same amount." },
      { use: "oil", note: "Use the same amount." },
    ],
  },
  cream: {
    names: ["cream", "heavy cream", "whipping cream", "cooking cream"],
    has: ["milk"],
    origin: "dairy",
    colour: "#fdf6e0",
    swaps: [{ use: "coconut_milk", note: "Tastes of coconut." }],
  },
  sour_cream: {
    names: ["sour cream"],
    mayOrigin: "meat",
    has: ["milk"],
    origin: "dairy",
    colour: "#fdfcf6",
    swaps: [{ use: "yogurt", note: "Use thick, plain yogurt." }],
  },
  cheddar: {
    names: ["cheddar", "cheddar cheese", "shredded cheese", "cheese", "old cheddar", "marble cheese"],
    mayOrigin: "meat",
    has: ["milk"],
    may: ["egg"],
    origin: "dairy",
    colour: "#f2a93b",
    swaps: [{ use: "mozzarella", note: "Milder." }],
  },
  mozzarella: {
    names: ["mozzarella", "mozzarella cheese"],
    mayOrigin: "meat",
    has: ["milk"],
    origin: "dairy",
    colour: "#fcf5dc",
    swaps: [{ use: "cheddar", note: "Stronger, and melts less smoothly." }],
  },
  parmesan: {
    names: ["parmesan", "parmesan cheese", "parmigiano reggiano"],
    mayOrigin: "meat",
    has: ["milk"],
    may: ["egg"],
    origin: "dairy",
    colour: "#f2dc9a",
  },
  feta: {
    names: ["feta", "feta cheese"],
    mayOrigin: "meat",
    has: ["milk"],
    origin: "dairy",
    colour: "#fdfcf6",
    swaps: [{ use: "paneer", note: "Add a little salt and lemon." }],
  },
  paneer: {
    names: ["paneer"],
    has: ["milk"],
    origin: "dairy",
    colour: "#fbf1d2",
    swaps: [{ use: "tofu", note: "Use firm tofu, pressed dry. The same amount." }],
  },
  egg: {
    names: ["egg", "large egg", "egg white", "egg yolk"],
    has: ["egg"],
    origin: "egg",
    colour: "#f8c332",
    swaps: [
      { use: "yogurt", note: "For baking. Use 60 g for each egg." },
      { use: "chia_seeds", note: "For baking. Mix 1 tbsp, ground, with 3 tbsp of water for each egg." },
    ],
  },
  // Plant drinks and soy
  soy_drink: { names: ["soy milk", "soy beverage", "soy drink"], has: ["soy"], colour: "#f8f1dc" },
  oat_drink: {
    names: ["oat milk", "oat beverage", "oat drink"],
    madeFrom: ["oats"],
    may: ["gluten"],
    colour: "#f3e8cf",
  },
  almond_drink: {
    names: ["almond milk", "almond beverage", "almond drink"],
    madeFrom: ["almonds"],
    has: ["tree_nut"],
    colour: "#f7efdf",
  },
  coconut_milk: {
    names: ["coconut milk"],
    madeFrom: ["coconut"],
    may: ["sulphites"],
    colour: "#fbf8f0",
    swaps: [{ use: "cream", note: "Loses the taste of coconut." }],
  },
  coconut: {
    names: ["coconut", "shredded coconut", "desiccated coconut"],
    may: ["sulphites"],
    colour: "#fbf8f0",
  },
  tofu: {
    names: ["tofu", "firm tofu", "extra firm tofu"],
    has: ["soy"],
    colour: "#f6ecd2",
    swaps: [
      { use: "paneer", note: "Use the same amount." },
      { use: "chickpeas", note: "Use the same amount, cooked." },
    ],
  },
  // Meat and fish. Never in a recipe here, and listed so that they are recognised.
  chicken: {
    names: ["chicken", "chicken breast", "chicken thigh"],
    origin: "meat",
    colour: "#e2b07a",
    swaps: [
      { use: "tofu", note: "Use firm tofu, and cook it for less time." },
      { use: "paneer", note: "Add it near the end." },
    ],
  },
  meat: {
    names: ["meat", "ground meat", "lamb", "mutton", "goat meat", "veal", "duck", "venison", "meatball"],
    origin: "meat",
    colour: "#8b4a35",
    swaps: [{ use: "lentils", note: "Use cooked brown lentils." }],
  },
  ground_beef: {
    names: ["ground beef", "minced beef", "lean ground beef"],
    madeFrom: ["beef"],
    origin: "meat",
    colour: "#8b4a35",
    swaps: [{ use: "lentils", note: "Use cooked brown lentils." }],
  },
  beef: { names: ["beef", "steak", "stewing beef"], origin: "meat", colour: "#8b3f33" },
  pork: { names: ["pork", "pork chop", "pork tenderloin"], origin: "meat", colour: "#dba08c" },
  bacon: {
    names: ["bacon", "ham"],
    madeFrom: ["pork"],
    origin: "meat",
    may: ["gluten", "soy", "milk"],
    readyMade: true,
    colour: "#c0584b",
  },
  cured_meat: {
    names: ["cured meat", "pepperoni", "salami", "prosciutto", "pancetta", "chorizo", "hot dog"],
    madeFrom: ["pork"],
    origin: "meat",
    may: ["gluten", "soy", "milk", "mustard", "sulphites"],
    readyMade: true,
    colour: "#b0503c",
  },
  gelatin: { names: ["gelatin", "gelatine"], origin: "meat", colour: "#f3e9cf" },
  lard: { names: ["lard", "suet", "tallow"], origin: "meat", colour: "#fbf6ea" },
  sausage: {
    names: ["sausage", "italian sausage"],
    madeFrom: ["pork"],
    origin: "meat",
    may: ["gluten", "soy", "milk", "mustard", "sulphites"],
    readyMade: true,
    colour: "#a3523c",
  },
  turkey: { names: ["turkey", "ground turkey"], origin: "meat", colour: "#dcab84" },
  salmon: { names: ["salmon", "salmon fillet"], has: ["fish"], origin: "fish", colour: "#f08b68" },
  tuna: { names: ["tuna", "canned tuna"], has: ["fish"], may: ["soy"], origin: "fish", colour: "#d9a38f" },
  white_fish: {
    names: [
      "fish",
      "cod",
      "tilapia",
      "haddock",
      "white fish",
      "fish fillet",
      "halibut",
      "trout",
      "mackerel",
      "sardine",
      "anchovy",
    ],
    has: ["fish"],
    origin: "fish",
    colour: "#f1e4d2",
  },
  shrimp: {
    names: ["shrimp", "prawn"],
    has: ["shellfish"],
    may: ["sulphites"],
    origin: "fish",
    colour: "#f29a80",
  },
  shellfish: {
    names: ["shellfish", "crab", "lobster", "scallop", "clam", "mussel", "oyster", "squid", "calamari"],
    has: ["shellfish"],
    origin: "fish",
    colour: "#f0b49a",
  },
  fish_sauce: {
    names: ["fish sauce", "fish stock", "worcestershire sauce"],
    has: ["fish"],
    may: ["gluten", "shellfish"],
    origin: "fish",
    readyMade: true,
    colour: "#8a4b22",
    swaps: [{ use: "soy_sauce", note: "Use a little less, and add a squeeze of lime." }],
  },
  // Grains
  rice: {
    names: ["rice", "basmati rice", "jasmine rice", "white rice", "long grain rice"],
    colour: "#faf6e8",
    swaps: [{ use: "quinoa", note: "Cooks in about 15 minutes." }],
  },
  brown_rice: { names: ["brown rice"], madeFrom: ["rice"], colour: "#d3b88c" },
  flattened_rice: { names: ["poha", "flattened rice", "beaten rice"], madeFrom: ["rice"], colour: "#f6eed8" },
  quinoa: { names: ["quinoa"], colour: "#e2cf9f" },
  oats: { names: ["oat", "rolled oat", "quick oat", "oatmeal"], may: ["gluten"], colour: "#e2cda2" },
  flour: { names: ["flour", "all purpose flour", "white flour"], has: ["gluten"], colour: "#f6efdf" },
  whole_wheat_flour: {
    names: ["whole wheat flour", "atta"],
    madeFrom: ["flour"],
    has: ["gluten"],
    colour: "#ddc196",
    swaps: [{ use: "flour", note: "Use a little less water." }],
  },
  chickpea_flour: {
    names: ["chickpea flour", "besan", "gram flour"],
    madeFrom: ["chickpeas"],
    colour: "#ecce74",
  },
  semolina: { names: ["semolina", "sooji", "suji", "rava"], has: ["gluten"], colour: "#f3df9f" },
  pasta: {
    names: ["pasta", "spaghetti", "penne", "fusilli", "macaroni", "linguine"],
    has: ["gluten"],
    may: ["egg"],
    colour: "#f2d67e",
    swaps: [{ use: "rice_noodles", note: "No gluten. Soak or boil as the package says." }],
  },
  rice_noodles: { names: ["rice noodle", "rice vermicelli"], madeFrom: ["rice"], colour: "#f8f3e4" },
  egg_noodles: {
    names: ["egg noodle"],
    has: ["gluten", "egg"],
    origin: "egg",
    may: ["soy"],
    readyMade: true,
    colour: "#f0cf72",
    swaps: [
      { use: "noodles", note: "Read the label, because some have egg." },
      { use: "rice_noodles", note: "No gluten." },
    ],
  },
  vermicelli: { names: ["vermicelli", "wheat vermicelli"], has: ["gluten"], colour: "#f0dca0" },
  noodles: {
    names: ["noodle", "ramen noodle", "wheat noodle"],
    has: ["gluten"],
    may: ["egg", "soy"],
    readyMade: true,
    colour: "#f0cf72",
    swaps: [{ use: "rice_noodles", note: "No gluten." }],
  },
  bread: {
    names: ["bread", "sourdough bread", "sourdough", "whole wheat bread", "white bread", "baguette"],
    mayOrigin: "fungus",
    has: ["gluten"],
    may: ["milk", "egg", "soy", "sesame"],
    readyMade: true,
    colour: "#cf9a5a",
  },
  /** Apart from bread, because a loaf isn't one of eight buns. */
  buns: {
    names: ["bun", "pav", "bread roll", "burger bun"],
    madeFrom: ["bread"],
    mayOrigin: "fungus",
    has: ["gluten"],
    may: ["milk", "egg", "soy", "sesame"],
    readyMade: true,
    colour: "#d9a868",
    swaps: [{ use: "bread", note: "Toast two slices for each bun." }],
  },
  tortilla: {
    names: ["tortilla", "flour tortilla", "wrap"],
    has: ["gluten"],
    may: ["milk", "soy"],
    readyMade: true,
    colour: "#ecd3a0",
    swaps: [
      { use: "corn_tortilla", note: "Usually made without wheat. Smaller." },
      { use: "flatbread", note: "Thicker." },
    ],
  },
  corn_tortilla: {
    names: ["corn tortilla"],
    madeFrom: ["corn"],
    may: ["gluten"],
    readyMade: true,
    colour: "#efcf7c",
  },
  flatbread: {
    names: ["naan", "roti", "chapati", "pita", "pita bread", "flatbread"],
    has: ["gluten"],
    may: ["milk", "egg", "sesame"],
    readyMade: true,
    colour: "#e3bd80",
  },
  // Beans and lentils
  chickpeas: {
    names: ["chickpea", "garbanzo bean", "canned chickpea"],
    colour: "#e4bf74",
    swaps: [{ use: "white_beans", note: "Softer." }],
  },
  black_beans: {
    names: ["black bean", "canned black bean"],
    colour: "#3d2f3a",
    swaps: [{ use: "kidney_beans", note: "Use the same amount." }],
  },
  kidney_beans: {
    names: ["kidney bean", "rajma", "red kidney bean"],
    colour: "#8e3431",
    swaps: [{ use: "black_beans", note: "Use the same amount." }],
  },
  white_beans: {
    names: ["white bean", "cannellini bean", "navy bean"],
    colour: "#f1e6cd",
    swaps: [{ use: "chickpeas", note: "Firmer." }],
  },
  lentils: { names: ["lentil", "brown lentil", "green lentil"], colour: "#8a7440" },
  red_lentils: {
    names: ["red lentil", "masoor dal"],
    colour: "#ee9a55",
    swaps: [{ use: "mung_dal", note: "Cooks in about the same time." }],
  },
  mung_dal: {
    names: ["mung dal", "moong dal", "split mung bean", "yellow mung bean", "mung bean"],
    colour: "#f0cf5c",
    swaps: [{ use: "red_lentils", note: "Cooks in about the same time." }],
  },
  toor_dal: {
    names: ["toor dal", "tur dal", "pigeon pea", "arhar dal"],
    colour: "#eec04f",
    swaps: [{ use: "mung_dal", note: "Lighter, and cooks faster." }],
  },
  chana_dal: {
    names: ["chana dal", "split chickpea"],
    madeFrom: ["chickpeas"],
    colour: "#e8b84e",
    swaps: [{ use: "toor_dal", note: "Cooks faster." }],
  },
  urad_dal: { names: ["urad dal", "split black gram", "black gram"], colour: "#efe7d0" },
  // Nuts and seeds
  peanuts: {
    names: ["peanut", "groundnut"],
    has: ["peanut"],
    may: ["tree_nut"],
    colour: "#c98f4e",
    swaps: [
      { use: "cashews", note: "Use the same amount, roasted." },
      { use: "sunflower_seeds", note: "No nuts." },
    ],
  },
  peanut_butter: {
    names: ["peanut butter"],
    madeFrom: ["peanuts"],
    has: ["peanut"],
    may: ["tree_nut", "soy"],
    colour: "#c08642",
    swaps: [{ use: "tahini", note: "More bitter. Add a little sugar." }],
  },
  cashews: {
    names: ["cashew", "cashew nut"],
    has: ["tree_nut"],
    may: ["peanut"],
    colour: "#ead3a4",
    swaps: [{ use: "sunflower_seeds", note: "No nuts." }],
  },
  almonds: { names: ["almond", "ground almond"], has: ["tree_nut"], may: ["peanut"], colour: "#b9793f" },
  walnuts: { names: ["walnut", "pecan"], has: ["tree_nut"], may: ["peanut"], colour: "#8f6238" },
  pistachios: { names: ["pistachio"], has: ["tree_nut"], may: ["peanut"], colour: "#a9b665" },
  sunflower_seeds: {
    names: ["sunflower seed", "pumpkin seed"],
    may: ["tree_nut", "peanut"],
    colour: "#9b9a73",
  },
  sesame_seeds: { names: ["sesame seed"], has: ["sesame"], colour: "#f1e3bd" },
  tahini: { names: ["tahini"], madeFrom: ["sesame_seeds"], has: ["sesame"], colour: "#dcc08b" },
  chia_seeds: { names: ["chia seed", "chia", "flax seed"], colour: "#5b5560" },
  // Oils, sauces and other basics
  oil: {
    names: [
      "oil",
      "vegetable oil",
      "canola oil",
      "cooking oil",
      "sunflower oil",
      "olive oil",
      "extra virgin olive oil",
    ],
    colour: "#e4cf56",
    swaps: [
      { use: "ghee", note: "Use the same amount." },
      { use: "butter", note: "Keep the heat lower." },
    ],
  },
  sesame_oil: {
    names: ["sesame oil", "toasted sesame oil"],
    madeFrom: ["sesame_seeds"],
    has: ["sesame"],
    colour: "#c48a35",
  },
  vinegar: {
    names: ["vinegar", "white vinegar", "rice vinegar", "apple cider vinegar", "red wine vinegar"],
    may: ["sulphites", "gluten"],
    colour: "#efe3b5",
    swaps: [{ use: "lemon", note: "Use the juice, the same amount." }],
  },
  soy_sauce: {
    names: ["soy sauce"],
    has: ["soy", "gluten"],
    colour: "#3b2318",
    swaps: [{ use: "tamari", note: "Usually made without wheat. Read the label." }],
  },
  tamari: {
    names: ["tamari"],
    madeFrom: ["soy_sauce"],
    has: ["soy"],
    may: ["gluten"],
    colour: "#3b2318",
    swaps: [{ use: "soy_sauce", note: "Contains wheat." }],
  },
  mustard: {
    names: ["mustard", "dijon mustard", "yellow mustard"],
    madeFrom: ["mustard_seeds"],
    has: ["mustard"],
    may: ["sulphites"],
    colour: "#d9a828",
  },
  mayonnaise: {
    names: ["mayonnaise", "mayo"],
    madeFrom: ["egg"],
    has: ["egg"],
    may: ["mustard", "soy", "milk"],
    origin: "egg",
    readyMade: true,
    colour: "#fbf3d6",
    swaps: [{ use: "eggless_mayonnaise", note: "Use the same amount." }],
  },
  eggless_mayonnaise: {
    names: ["eggless mayonnaise", "eggless mayo", "vegan mayonnaise", "vegan mayo"],
    may: ["mustard", "soy", "milk"],
    readyMade: true,
    colour: "#fbf3d6",
  },
  stock: {
    names: ["vegetable stock", "vegetable broth", "stock cube", "bouillon"],
    mayOrigin: "root",
    may: ["gluten", "celery", "soy", "milk"],
    readyMade: true,
    colour: "#d8a94f",
    swaps: [{ use: "water", note: "Add a little more salt." }],
  },
  chicken_stock: {
    names: ["chicken stock", "chicken broth", "beef stock", "beef broth", "bone broth"],
    madeFrom: ["chicken"],
    origin: "meat",
    may: ["gluten", "celery", "soy", "milk"],
    readyMade: true,
    colour: "#dfb35a",
    swaps: [{ use: "stock", note: "No meat." }],
  },
  curry_paste: {
    names: ["curry paste", "red curry paste", "green curry paste"],
    madeFrom: ["chili", "garlic"],
    mayOrigin: "fish",
    may: ["shellfish", "fish", "soy", "peanut"],
    readyMade: true,
    colour: "#b23b27",
  },
  sev: {
    names: ["sev", "nylon sev"],
    madeFrom: ["chickpea_flour"],
    may: ["gluten", "peanut"],
    readyMade: true,
    colour: "#efb93e",
  },
  salsa: {
    names: ["salsa"],
    madeFrom: ["tomato", "onion"],
    may: ["sulphites"],
    readyMade: true,
    colour: "#c8402c",
  },
  water: { names: ["water"], colour: "#d7ecf3" },
  sugar: {
    names: ["sugar", "brown sugar", "white sugar", "granulated sugar", "cane sugar", "jaggery"],
    colour: "#f7f0e2",
    swaps: [{ use: "maple_syrup", note: "Use three quarters of the amount." }],
  },
  honey: {
    names: ["honey"],
    origin: "honey",
    colour: "#eaa52d",
    swaps: [{ use: "maple_syrup", note: "Use the same amount." }],
  },
  maple_syrup: {
    names: ["maple syrup"],
    colour: "#a65a21",
    swaps: [{ use: "honey", note: "Use the same amount." }],
  },
  baking_powder: { names: ["baking powder"], may: ["gluten"], colour: "#fbfaf6" },
  baking_soda: { names: ["baking soda"], colour: "#fbfaf6" },
  cocoa: { names: ["cocoa", "cocoa powder"], may: ["milk"], colour: "#5a3524" },
  chocolate: {
    names: ["chocolate", "dark chocolate", "chocolate chip"],
    madeFrom: ["cocoa"],
    may: ["milk", "soy", "tree_nut", "peanut", "gluten"],
    readyMade: true,
    colour: "#4b2a1c",
  },
  vanilla: { names: ["vanilla", "vanilla extract"], colour: "#7a5230" },
  yeast: { names: ["yeast", "instant yeast"], origin: "fungus", colour: "#d7bd8c" },
  // Spices
  salt: { names: ["salt", "sea salt", "table salt", "kosher salt"], colour: "#ffffff" },
  black_pepper: { names: ["black pepper", "pepper", "ground pepper"], colour: "#3d3a36" },
  cumin: { names: ["cumin", "cumin seed", "ground cumin", "jeera"], colour: "#9a6a35" },
  mustard_seeds: { names: ["mustard seed"], has: ["mustard"], colour: "#3f3024" },
  turmeric: { names: ["turmeric", "ground turmeric", "turmeric powder"], colour: "#e8a91c" },
  coriander: {
    names: ["coriander", "ground coriander", "coriander powder", "coriander seed"],
    colour: "#b99559",
  },
  chili_powder: {
    names: ["chili powder", "chilli powder", "red chili powder", "cayenne", "cayenne pepper"],
    madeFrom: ["chili"],
    // In North America it is often a blend with garlic.
    mayOrigin: "root",
    may: ["gluten"],
    colour: "#bb3a22",
  },
  chili_flakes: {
    names: ["chili flake", "red pepper flake", "chilli flake"],
    madeFrom: ["chili"],
    colour: "#bb3a22",
    swaps: [{ use: "chili_powder", note: "Use half the amount." }],
  },
  paprika: { names: ["paprika", "smoked paprika"], colour: "#c24a24" },
  garam_masala: {
    names: ["garam masala"],
    madeFrom: ["cumin", "coriander", "cinnamon"],
    may: ["gluten", "mustard"],
    colour: "#83552c",
  },
  curry_powder: {
    names: ["curry powder"],
    madeFrom: ["turmeric", "coriander", "cumin"],
    mayOrigin: "root",
    may: ["mustard", "gluten", "celery"],
    colour: "#d99a24",
  },
  cinnamon: { names: ["cinnamon", "ground cinnamon"], colour: "#a05f30" },
  carom_seeds: { names: ["carom seed", "ajwain"], colour: "#8d7445" },
  fennel_seeds: { names: ["fennel seed", "saunf"], colour: "#a3ad6b" },
  fenugreek_seeds: { names: ["fenugreek seed", "methi seed"], colour: "#c49a45" },
  mango_powder: {
    names: ["dry mango powder", "mango powder", "amchur"],
    colour: "#cfae78",
    swaps: [{ use: "lemon", note: "A squeeze of juice at the end." }],
  },
  saffron: { names: ["saffron"], colour: "#d9571e" },
  cardamom: { names: ["cardamom", "ground cardamom"], colour: "#a8b57a" },
  oregano: {
    names: ["oregano", "dried oregano", "italian seasoning", "dried basil", "thyme", "dried thyme"],
    colour: "#6f7d3e",
  },
  asafoetida: { names: ["asafoetida", "hing"], may: ["gluten"], colour: "#d8c08a" },
});
export type IngredientKey = keyof typeof INGREDIENTS;

export const isIngredientKey = (key: string): key is IngredientKey => Object.hasOwn(INGREDIENTS, key);
export const factsOf = (key: IngredientKey): IngredientFacts => INGREDIENTS[key];
export const labelOf = (key: IngredientKey): string => factsOf(key).names[0]!;

/** What a household can say it always has, so nobody has to keep count of salt. */
export const STAPLES = [
  "salt",
  "black_pepper",
  "water",
  "oil",
  "sugar",
  "flour",
  "vinegar",
  "cumin",
  "turmeric",
  "chili_powder",
] as const satisfies readonly IngredientKey[];

/** Counted on until a household says what it really keeps. */
export const USUAL_STAPLES = [
  "salt",
  "black_pepper",
  "water",
  "oil",
  "sugar",
] as const satisfies readonly (typeof STAPLES)[number][];

export const CUISINES = [
  "Indian",
  "Italian",
  "Mexican",
  "Mediterranean",
  "Middle Eastern",
  "Chinese",
  "Thai",
  "Japanese",
  "North American",
  "European",
] as const;
export type Cuisine = (typeof CUISINES)[number];

export const MEAL_TYPES = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
} as const;
export type MealType = keyof typeof MEAL_TYPES;

export const DIFFICULTIES = { easy: "Easy", medium: "Some skill", hard: "Takes practice" } as const;
export type Difficulty = keyof typeof DIFFICULTIES;
