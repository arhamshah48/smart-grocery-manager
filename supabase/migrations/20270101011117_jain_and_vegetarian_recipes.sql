-- The app's own recipes are vegetarian from here on: no meat, fish or eggs. Most of the new ones
-- are Pure Jain too, so a household that leaves out roots has a full week to choose from.
-- tests/unit/lib/curated-recipes.test.ts checks all of this against src/constants/ingredients.ts.

-- A meal that was planned from one of these keeps its name. Only the recipe goes.
delete from public.recipes
where household_id is null and source = 'curated' and id in (
  'c0000000-0000-4000-8000-000000000013',
  'c0000000-0000-4000-8000-000000000014',
  'c0000000-0000-4000-8000-000000000015',
  'c0000000-0000-4000-8000-000000000016',
  'c0000000-0000-4000-8000-000000000021',
  'c0000000-0000-4000-8000-000000000025',
  'c0000000-0000-4000-8000-000000000026',
  'c0000000-0000-4000-8000-000000000029',
  'c0000000-0000-4000-8000-000000000030',
  'c0000000-0000-4000-8000-000000000032',
  'c0000000-0000-4000-8000-000000000034'
);

-- Pescatarian isn't a choice any more, so whoever had it is asked again. Vegan is vegetarian too.
update public.food_rules
set diets = array_remove(diets, 'pescatarian')
where 'pescatarian' = any (diets);
update public.food_rules
set diets = array_prepend('vegetarian', diets)
where 'vegan' = any (diets) and not diets && array['vegetarian', 'jain'];

-- Vegetarian or Pure Jain, chosen before any recipe is shown. It changes that and nothing else,
-- so two people who save at the same moment can't undo each other's allergies.
create function private.choose_kitchen(p_household_id uuid, p_kitchen text, p_staples text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(p_household_id, 'member');
  if p_kitchen is null or p_kitchen not in ('vegetarian', 'jain') then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  -- The staples are what the app counts on until a household says what it really keeps.
  insert into public.food_rules as f (household_id, diets, staples)
  values (p_household_id, array[p_kitchen], p_staples)
  on conflict (household_id) do update set
    diets = array_prepend(p_kitchen, array_remove(array_remove(f.diets, 'vegetarian'), 'jain'));
  perform private.log_activity(p_household_id, 'food_rules.changed', 'food_rules', null);
end;
$$;

create function public.choose_kitchen(p_household_id uuid, p_kitchen text, p_staples text[] default '{}')
returns void language sql security invoker set search_path = ''
as $$ select private.choose_kitchen(p_household_id, p_kitchen, p_staples); $$;

grant execute on function
  private.choose_kitchen(uuid, text, text[]),
  public.choose_kitchen(uuid, text, text[])
to authenticated;

-- Written for this app, like the others. No instructions were copied from anyone.
with source as (
  select * from jsonb_array_elements($recipes$[
  {"id": "c0000000-0000-4000-8000-000000000038", "title": "Toor dal tadka, no onion or garlic", "summary": "Smooth pigeon peas finished with hot ghee, cumin and asafoetida.", "cuisine": "Indian", "meal_types": ["lunch", "dinner"], "difficulty": "easy", "prep_minutes": 10, "cook_minutes": 35, "servings": 4, "vessel": "bowl",
   "ingredients": [
     {"name": "Toor dal", "quantity": 200, "unit": "g", "preparation": "rinsed"},
     {"name": "Tomatoes", "quantity": 200, "unit": "g", "other_quantity": 2, "other_unit": "item", "preparation": "chopped"},
     {"name": "Green chili", "quantity": 1, "unit": "item", "preparation": "slit"},
     {"name": "Turmeric", "quantity": 0.5, "unit": "tsp"},
     {"name": "Ghee", "quantity": 2, "unit": "tbsp"},
     {"name": "Cumin seeds", "quantity": 1, "unit": "tsp"},
     {"name": "Asafoetida", "quantity": 0.25, "unit": "tsp"},
     {"name": "Chili powder", "quantity": 0.5, "unit": "tsp"},
     {"name": "Salt"},
     {"name": "Lemon", "quantity": 0.5, "unit": "item", "preparation": "juiced", "is_optional": true},
     {"name": "Cilantro", "quantity": 10, "unit": "g", "preparation": "chopped", "is_optional": true}],
   "steps": [
     "Simmer the dal with the turmeric and 900 mL of water for 25 minutes, until it falls apart. Skim off the foam.",
     "Add the tomatoes, green chili and salt, and cook for 8 more minutes. Whisk until smooth, with more water if it is too thick.",
     "Heat the ghee in a small pan. Add the cumin, and when it crackles, the asafoetida and chili powder. Take it off the heat at once.",
     "Pour it over the dal. Finish with lemon and cilantro, and eat it with rice."]},
  {"id": "c0000000-0000-4000-8000-000000000039", "title": "Paneer butter masala, no onion or garlic", "summary": "Paneer in a silky tomato and cashew sauce.", "cuisine": "Indian", "meal_types": ["lunch", "dinner"], "difficulty": "medium", "prep_minutes": 10, "cook_minutes": 25, "servings": 3, "vessel": "bowl",
   "ingredients": [
     {"name": "Paneer", "quantity": 300, "unit": "g", "preparation": "in 2 cm cubes"},
     {"name": "Crushed tomatoes", "quantity": 400, "unit": "g", "other_quantity": 1, "other_unit": "item", "preparation": "1 can"},
     {"name": "Cashews", "quantity": 40, "unit": "g"},
     {"name": "Butter", "quantity": 30, "unit": "g"},
     {"name": "Cream", "quantity": 60, "unit": "ml"},
     {"name": "Cumin seeds", "quantity": 0.5, "unit": "tsp"},
     {"name": "Dry ginger", "quantity": 0.25, "unit": "tsp"},
     {"name": "Ground coriander", "quantity": 1, "unit": "tsp"},
     {"name": "Chili powder", "quantity": 0.5, "unit": "tsp"},
     {"name": "Garam masala", "quantity": 1, "unit": "tsp"},
     {"name": "Fenugreek leaves", "quantity": 1, "unit": "tbsp", "preparation": "dried, rubbed between the palms"},
     {"name": "Sugar", "quantity": 1, "unit": "tsp"},
     {"name": "Salt"}],
   "steps": [
     "Soak the cashews in hot water for 10 minutes. Blend them with the tomatoes until completely smooth.",
     "Melt the butter and let the cumin crackle in it. Stir in the dry ginger, coriander and chili powder for a few seconds.",
     "Add the tomato sauce, sugar and salt. Simmer for 12 minutes, stirring often, until it thickens and the butter shows at the edges.",
     "Loosen it with 100 mL of water. Add the paneer and garam masala and simmer for 4 minutes. Stir in the cream and fenugreek leaves."]},
  {"id": "c0000000-0000-4000-8000-000000000040", "title": "Gujarati kadhi", "summary": "A thin, sweet and sour yogurt soup to pour over rice or khichdi.", "cuisine": "Indian", "meal_types": ["lunch", "dinner"], "difficulty": "easy", "prep_minutes": 5, "cook_minutes": 20, "servings": 3, "vessel": "bowl",
   "ingredients": [
     {"name": "Plain yogurt", "quantity": 400, "unit": "g"},
     {"name": "Chickpea flour", "quantity": 30, "unit": "g"},
     {"name": "Sugar", "quantity": 1, "unit": "tbsp", "preparation": "or jaggery"},
     {"name": "Green chili", "quantity": 1, "unit": "item", "preparation": "slit"},
     {"name": "Dry ginger", "quantity": 0.25, "unit": "tsp"},
     {"name": "Ghee", "quantity": 1, "unit": "tbsp"},
     {"name": "Mustard seeds", "quantity": 0.5, "unit": "tsp"},
     {"name": "Cumin seeds", "quantity": 0.5, "unit": "tsp"},
     {"name": "Fenugreek seeds", "quantity": 0.25, "unit": "tsp"},
     {"name": "Curry leaves", "quantity": 8, "unit": "item"},
     {"name": "Asafoetida", "quantity": 0.25, "unit": "tsp"},
     {"name": "Salt"},
     {"name": "Cilantro", "quantity": 10, "unit": "g", "preparation": "chopped", "is_optional": true}],
   "steps": [
     "Whisk the yogurt, chickpea flour, sugar, dry ginger and salt with 600 mL of water until there are no lumps.",
     "Bring it slowly to a simmer, stirring all the time so the yogurt doesn't split. Simmer gently for 10 minutes with the green chili.",
     "Heat the ghee. Add the mustard seeds, and when they pop, the cumin, fenugreek seeds, curry leaves and asafoetida.",
     "Stir that into the kadhi and simmer for 2 more minutes. Scatter cilantro over it."]},
  {"id": "c0000000-0000-4000-8000-000000000041", "title": "Rajma, no onion or garlic", "summary": "Kidney beans in a thick tomato sauce, for a plate of rice.", "cuisine": "Indian", "meal_types": ["lunch", "dinner"], "difficulty": "easy", "prep_minutes": 5, "cook_minutes": 35, "servings": 4, "vessel": "bowl",
   "ingredients": [
     {"name": "Kidney beans", "quantity": 480, "unit": "g", "other_quantity": 2, "other_unit": "item", "preparation": "cooked weight, or 2 cans, drained"},
     {"name": "Crushed tomatoes", "quantity": 400, "unit": "g", "other_quantity": 1, "other_unit": "item", "preparation": "1 can"},
     {"name": "Plain yogurt", "quantity": 60, "unit": "g", "preparation": "whisked"},
     {"name": "Ghee", "quantity": 2, "unit": "tbsp"},
     {"name": "Cumin seeds", "quantity": 1, "unit": "tsp"},
     {"name": "Asafoetida", "quantity": 0.25, "unit": "tsp"},
     {"name": "Dry ginger", "quantity": 0.5, "unit": "tsp"},
     {"name": "Ground coriander", "quantity": 2, "unit": "tsp"},
     {"name": "Turmeric", "quantity": 0.25, "unit": "tsp"},
     {"name": "Chili powder", "quantity": 0.5, "unit": "tsp"},
     {"name": "Garam masala", "quantity": 1, "unit": "tsp"},
     {"name": "Salt"},
     {"name": "Cilantro", "quantity": 10, "unit": "g", "preparation": "chopped", "is_optional": true}],
   "steps": [
     "Heat the ghee and let the cumin crackle in it. Add the asafoetida, then the tomatoes, dry ginger, coriander, turmeric, chili powder and salt.",
     "Cook for 10 minutes, until the sauce is thick. Lower the heat and stir in the yogurt, a spoon at a time.",
     "Add the beans and 250 mL of water. Simmer for 20 minutes, and crush a few beans against the pan to thicken it.",
     "Stir in the garam masala and finish with cilantro."]},
  {"id": "c0000000-0000-4000-8000-000000000042", "title": "Chole, no onion or garlic", "summary": "Chickpeas with a dark, tangy spice mix.", "cuisine": "Indian", "meal_types": ["lunch", "dinner"], "difficulty": "easy", "prep_minutes": 10, "cook_minutes": 30, "servings": 4, "vessel": "bowl",
   "ingredients": [
     {"name": "Chickpeas", "quantity": 480, "unit": "g", "other_quantity": 2, "other_unit": "item", "preparation": "cooked weight, or 2 cans, drained"},
     {"name": "Tomatoes", "quantity": 300, "unit": "g", "other_quantity": 3, "other_unit": "item", "preparation": "finely chopped"},
     {"name": "Oil", "quantity": 3, "unit": "tbsp"},
     {"name": "Cumin seeds", "quantity": 1, "unit": "tsp"},
     {"name": "Carom seeds", "quantity": 0.25, "unit": "tsp"},
     {"name": "Asafoetida", "quantity": 0.25, "unit": "tsp"},
     {"name": "Green chili", "quantity": 1, "unit": "item", "preparation": "slit"},
     {"name": "Dry ginger", "quantity": 0.5, "unit": "tsp"},
     {"name": "Ground coriander", "quantity": 1, "unit": "tbsp"},
     {"name": "Chili powder", "quantity": 0.5, "unit": "tsp"},
     {"name": "Dry mango powder", "quantity": 1, "unit": "tsp"},
     {"name": "Garam masala", "quantity": 1, "unit": "tsp"},
     {"name": "Salt"},
     {"name": "Lemon", "quantity": 0.5, "unit": "item", "preparation": "to serve", "is_optional": true}],
   "steps": [
     "Heat the oil. Add the cumin and carom seeds, and when they crackle, the asafoetida and green chili.",
     "Add the tomatoes, dry ginger, coriander, chili powder and salt. Cook for 10 minutes, until the oil comes away from the sauce.",
     "Add the chickpeas and 300 mL of water. Simmer for 15 minutes, and crush some of them.",
     "Stir in the mango powder and garam masala, and cook for 2 more minutes. Serve with lemon."]},
  {"id": "c0000000-0000-4000-8000-000000000043", "title": "Sev tameta", "summary": "A quick, sweet and sour tomato curry, with crisp sev on top.", "cuisine": "Indian", "meal_types": ["lunch", "dinner"], "difficulty": "easy", "prep_minutes": 10, "cook_minutes": 15, "servings": 3, "vessel": "bowl",
   "ingredients": [
     {"name": "Tomatoes", "quantity": 500, "unit": "g", "other_quantity": 5, "other_unit": "item", "preparation": "chopped"},
     {"name": "Sev", "quantity": 100, "unit": "g"},
     {"name": "Oil", "quantity": 2, "unit": "tbsp"},
     {"name": "Mustard seeds", "quantity": 0.5, "unit": "tsp"},
     {"name": "Cumin seeds", "quantity": 0.5, "unit": "tsp"},
     {"name": "Asafoetida", "quantity": 0.25, "unit": "tsp"},
     {"name": "Turmeric", "quantity": 0.25, "unit": "tsp"},
     {"name": "Chili powder", "quantity": 1, "unit": "tsp"},
     {"name": "Ground coriander", "quantity": 2, "unit": "tsp"},
     {"name": "Sugar", "quantity": 1, "unit": "tbsp", "preparation": "or jaggery"},
     {"name": "Salt"},
     {"name": "Cilantro", "quantity": 10, "unit": "g", "preparation": "chopped", "is_optional": true}],
   "steps": [
     "Heat the oil and let the mustard seeds pop in it. Add the cumin and asafoetida.",
     "Add the tomatoes, turmeric, chili powder, coriander and salt. Cook for 6 minutes, until the tomatoes soften.",
     "Add the sugar and 250 mL of water, and simmer for 5 minutes.",
     "Stir in the sev just before you eat, so it keeps some bite. Scatter cilantro over it."]},
  {"id": "c0000000-0000-4000-8000-000000000044", "title": "Spiced okra", "summary": "Okra fried until its edges brown, with mango powder.", "cuisine": "Indian", "meal_types": ["lunch", "dinner"], "difficulty": "easy", "prep_minutes": 15, "cook_minutes": 20, "servings": 3, "vessel": "pan",
   "ingredients": [
     {"name": "Okra", "quantity": 500, "unit": "g", "preparation": "washed, dried well and sliced"},
     {"name": "Oil", "quantity": 3, "unit": "tbsp"},
     {"name": "Cumin seeds", "quantity": 1, "unit": "tsp"},
     {"name": "Asafoetida", "quantity": 0.25, "unit": "tsp"},
     {"name": "Turmeric", "quantity": 0.5, "unit": "tsp"},
     {"name": "Ground coriander", "quantity": 2, "unit": "tsp"},
     {"name": "Chili powder", "quantity": 0.5, "unit": "tsp"},
     {"name": "Dry mango powder", "quantity": 1, "unit": "tsp"},
     {"name": "Salt"}],
   "steps": [
     "Heat the oil in a wide pan. Let the cumin crackle in it, and add the asafoetida.",
     "Add the okra in one layer. Fry without a lid for 12 minutes, turning it now and then, until it is no longer sticky.",
     "Add the turmeric, coriander, chili powder and salt. Cook for 4 more minutes.",
     "Stir in the mango powder and eat with roti."]},
  {"id": "c0000000-0000-4000-8000-000000000045", "title": "Cabbage and peas with mustard seeds", "summary": "A light dry curry that is ready in less than half an hour.", "cuisine": "Indian", "meal_types": ["lunch", "dinner"], "difficulty": "easy", "prep_minutes": 10, "cook_minutes": 15, "servings": 4, "vessel": "pan",
   "ingredients": [
     {"name": "Cabbage", "quantity": 500, "unit": "g", "preparation": "finely shredded"},
     {"name": "Green peas", "quantity": 150, "unit": "g"},
     {"name": "Oil", "quantity": 2, "unit": "tbsp"},
     {"name": "Mustard seeds", "quantity": 1, "unit": "tsp"},
     {"name": "Curry leaves", "quantity": 8, "unit": "item"},
     {"name": "Asafoetida", "quantity": 0.25, "unit": "tsp"},
     {"name": "Green chili", "quantity": 1, "unit": "item", "preparation": "slit"},
     {"name": "Turmeric", "quantity": 0.5, "unit": "tsp"},
     {"name": "Ground coriander", "quantity": 1, "unit": "tsp"},
     {"name": "Salt"},
     {"name": "Coconut", "quantity": 30, "unit": "g", "preparation": "shredded", "is_optional": true}],
   "steps": [
     "Heat the oil and let the mustard seeds pop in it. Add the curry leaves, asafoetida and green chili.",
     "Add the cabbage, peas, turmeric, coriander and salt. Toss well.",
     "Cover and cook over medium heat for 8 minutes. Take off the lid and fry for 3 more, until the water is gone.",
     "Finish with coconut."]},
  {"id": "c0000000-0000-4000-8000-000000000046", "title": "Methi thepla", "summary": "Soft, spiced flatbreads that keep well for a trip.", "cuisine": "Indian", "meal_types": ["breakfast", "lunch", "snack"], "difficulty": "medium", "prep_minutes": 20, "cook_minutes": 25, "servings": 4, "vessel": "plate",
   "ingredients": [
     {"name": "Whole wheat flour", "quantity": 250, "unit": "g"},
     {"name": "Chickpea flour", "quantity": 30, "unit": "g"},
     {"name": "Fenugreek leaves", "quantity": 60, "unit": "g", "preparation": "fresh, chopped"},
     {"name": "Plain yogurt", "quantity": 80, "unit": "g"},
     {"name": "Sesame seeds", "quantity": 1, "unit": "tbsp"},
     {"name": "Carom seeds", "quantity": 0.5, "unit": "tsp"},
     {"name": "Turmeric", "quantity": 0.5, "unit": "tsp"},
     {"name": "Chili powder", "quantity": 1, "unit": "tsp"},
     {"name": "Sugar", "quantity": 1, "unit": "tsp"},
     {"name": "Oil", "quantity": 4, "unit": "tbsp"},
     {"name": "Salt"}],
   "steps": [
     "Mix the flours, fenugreek leaves, sesame seeds, spices, sugar, salt and 1 tbsp of the oil. Add the yogurt and just enough water for a soft dough. Rest it for 10 minutes.",
     "Divide it into 12 balls. Roll each into a thin round, with a little flour so it doesn't stick.",
     "Cook each one on a hot pan for a minute on both sides. Brush with oil, and press and turn it until brown spots appear.",
     "Stack them under a cloth so they stay soft. Eat with yogurt."]},
  {"id": "c0000000-0000-4000-8000-000000000047", "title": "Khaman dhokla", "summary": "Light, steamed squares of chickpea flour with mustard seeds.", "cuisine": "Indian", "meal_types": ["breakfast", "snack"], "difficulty": "medium", "prep_minutes": 15, "cook_minutes": 20, "servings": 4, "vessel": "plate",
   "ingredients": [
     {"name": "Chickpea flour", "quantity": 200, "unit": "g"},
     {"name": "Semolina", "quantity": 20, "unit": "g"},
     {"name": "Plain yogurt", "quantity": 120, "unit": "g"},
     {"name": "Lemon", "quantity": 1, "unit": "item", "preparation": "juiced"},
     {"name": "Sugar", "quantity": 1, "unit": "tbsp"},
     {"name": "Turmeric", "quantity": 0.25, "unit": "tsp"},
     {"name": "Baking soda", "quantity": 1, "unit": "tsp"},
     {"name": "Oil", "quantity": 2, "unit": "tbsp"},
     {"name": "Mustard seeds", "quantity": 1, "unit": "tsp"},
     {"name": "Sesame seeds", "quantity": 1, "unit": "tsp"},
     {"name": "Curry leaves", "quantity": 10, "unit": "item"},
     {"name": "Green chili", "quantity": 2, "unit": "item", "preparation": "slit"},
     {"name": "Salt"},
     {"name": "Cilantro", "quantity": 10, "unit": "g", "preparation": "chopped", "is_optional": true}],
   "steps": [
     "Whisk the chickpea flour, semolina, yogurt, lemon juice, half the sugar, the turmeric, salt and 160 mL of water until smooth. Let it stand for 10 minutes. Oil a 20 cm tin and bring water to the boil in a steamer.",
     "Stir in the baking soda. When the batter foams, pour it into the tin at once and steam it for 15 minutes, until a knife comes out clean.",
     "Heat the oil and let the mustard seeds pop in it. Add the sesame seeds, curry leaves and chilies, then 60 mL of water and the rest of the sugar. Let it boil once.",
     "Cut the dhokla into squares and spoon that over them. Scatter cilantro on top."]},
  {"id": "c0000000-0000-4000-8000-000000000048", "title": "Pav bhaji with green banana", "summary": "The street food classic, with green banana instead of potato.", "cuisine": "Indian", "meal_types": ["lunch", "dinner", "snack"], "difficulty": "medium", "prep_minutes": 15, "cook_minutes": 35, "servings": 4, "vessel": "pan",
   "ingredients": [
     {"name": "Plantain", "quantity": 400, "unit": "g", "other_quantity": 3, "other_unit": "item", "preparation": "green, peeled and cubed"},
     {"name": "Green peas", "quantity": 150, "unit": "g"},
     {"name": "Cabbage", "quantity": 150, "unit": "g", "preparation": "finely chopped"},
     {"name": "Bell pepper", "quantity": 150, "unit": "g", "other_quantity": 1, "other_unit": "item", "preparation": "finely chopped"},
     {"name": "Crushed tomatoes", "quantity": 400, "unit": "g", "other_quantity": 1, "other_unit": "item", "preparation": "1 can"},
     {"name": "Butter", "quantity": 60, "unit": "g"},
     {"name": "Cumin seeds", "quantity": 1, "unit": "tsp"},
     {"name": "Asafoetida", "quantity": 0.25, "unit": "tsp"},
     {"name": "Dry ginger", "quantity": 0.5, "unit": "tsp"},
     {"name": "Ground coriander", "quantity": 2, "unit": "tsp"},
     {"name": "Chili powder", "quantity": 1, "unit": "tsp"},
     {"name": "Turmeric", "quantity": 0.5, "unit": "tsp"},
     {"name": "Garam masala", "quantity": 1, "unit": "tsp"},
     {"name": "Pav", "quantity": 8, "unit": "item"},
     {"name": "Lemon", "quantity": 1, "unit": "item", "preparation": "in wedges"},
     {"name": "Salt"},
     {"name": "Cilantro", "quantity": 10, "unit": "g", "preparation": "chopped", "is_optional": true}],
   "steps": [
     "Boil the green banana, peas and cabbage in salted water for 15 minutes, until soft. Drain them, and keep a cup of the water.",
     "Melt half the butter and let the cumin crackle in it. Add the asafoetida and bell pepper and fry for 4 minutes.",
     "Add the tomatoes, dry ginger, coriander, chili powder, turmeric and salt. Cook for 8 minutes, until thick.",
     "Add the boiled vegetables and mash everything in the pan. Loosen it with the water, add the garam masala and simmer for 5 minutes.",
     "Toast the pav in the rest of the butter. Serve with lemon and cilantro."]},
  {"id": "c0000000-0000-4000-8000-000000000049", "title": "Dal dhokli", "summary": "Ribbons of spiced dough simmered in a sweet and sour dal.", "cuisine": "Indian", "meal_types": ["lunch", "dinner"], "difficulty": "medium", "prep_minutes": 20, "cook_minutes": 45, "servings": 4, "vessel": "bowl",
   "ingredients": [
     {"name": "Toor dal", "quantity": 150, "unit": "g", "preparation": "rinsed"},
     {"name": "Whole wheat flour", "quantity": 150, "unit": "g"},
     {"name": "Chickpea flour", "quantity": 20, "unit": "g"},
     {"name": "Tomatoes", "quantity": 100, "unit": "g", "other_quantity": 1, "other_unit": "item", "preparation": "chopped"},
     {"name": "Peanuts", "quantity": 30, "unit": "g", "is_optional": true},
     {"name": "Lemon", "quantity": 1, "unit": "item", "preparation": "juiced"},
     {"name": "Sugar", "quantity": 1.5, "unit": "tbsp", "preparation": "or jaggery"},
     {"name": "Ghee", "quantity": 2, "unit": "tbsp"},
     {"name": "Mustard seeds", "quantity": 1, "unit": "tsp"},
     {"name": "Curry leaves", "quantity": 10, "unit": "item"},
     {"name": "Asafoetida", "quantity": 0.25, "unit": "tsp"},
     {"name": "Turmeric", "quantity": 0.5, "unit": "tsp"},
     {"name": "Chili powder", "quantity": 1, "unit": "tsp"},
     {"name": "Carom seeds", "quantity": 0.25, "unit": "tsp"},
     {"name": "Salt"},
     {"name": "Cilantro", "quantity": 10, "unit": "g", "preparation": "chopped", "is_optional": true}],
   "steps": [
     "Simmer the dal with the peanuts, half the turmeric and 1 L of water for 30 minutes, until soft. Whisk it smooth.",
     "Mix the flours, carom seeds, the rest of the turmeric, a pinch of the chili powder, salt and 1 tbsp of the ghee. Add water for a firm dough, roll it out thin and cut it into diamonds.",
     "Add the tomatoes, lemon, sugar, chili powder, salt and 400 mL of water to the dal, and bring it to a boil.",
     "Drop in the dough a few pieces at a time, stirring so they don't stick. Simmer for 12 minutes.",
     "Heat the rest of the ghee and let the mustard seeds pop in it. Add the curry leaves and asafoetida, and pour it over. Scatter cilantro on top."]},
  {"id": "c0000000-0000-4000-8000-000000000050", "title": "Mung dal chilla with paneer", "summary": "Thin, crisp pancakes of ground dal. Soak the dal for three hours first.", "cuisine": "Indian", "meal_types": ["breakfast", "lunch", "snack"], "difficulty": "medium", "prep_minutes": 15, "cook_minutes": 20, "servings": 3, "vessel": "plate",
   "ingredients": [
     {"name": "Mung dal", "quantity": 200, "unit": "g", "preparation": "soaked for 3 hours and drained"},
     {"name": "Paneer", "quantity": 100, "unit": "g", "preparation": "crumbled"},
     {"name": "Green chili", "quantity": 1, "unit": "item"},
     {"name": "Dry ginger", "quantity": 0.25, "unit": "tsp"},
     {"name": "Cumin seeds", "quantity": 1, "unit": "tsp"},
     {"name": "Asafoetida", "quantity": 0.25, "unit": "tsp"},
     {"name": "Cilantro", "quantity": 15, "unit": "g", "preparation": "chopped"},
     {"name": "Oil", "quantity": 2, "unit": "tbsp"},
     {"name": "Salt"}],
   "steps": [
     "Blend the soaked dal, green chili, dry ginger and salt with about 120 mL of fresh water, to a smooth batter that pours slowly.",
     "Stir in the cumin, asafoetida and half the cilantro.",
     "Heat a pan and brush it with oil. Spread a ladle of batter thin and cook it for 3 minutes, until the edges lift.",
     "Scatter paneer and cilantro over it, fold it and cook for 1 more minute. Repeat with the rest."]},
  {"id": "c0000000-0000-4000-8000-000000000051", "title": "Paneer bhurji, no onion or garlic", "summary": "Crumbled paneer with tomato and pepper, on the table in 20 minutes.", "cuisine": "Indian", "meal_types": ["breakfast", "lunch", "dinner"], "difficulty": "easy", "prep_minutes": 10, "cook_minutes": 10, "servings": 2, "vessel": "pan",
   "ingredients": [
     {"name": "Paneer", "quantity": 250, "unit": "g", "preparation": "crumbled"},
     {"name": "Tomatoes", "quantity": 200, "unit": "g", "other_quantity": 2, "other_unit": "item", "preparation": "chopped"},
     {"name": "Bell pepper", "quantity": 100, "unit": "g", "other_quantity": 1, "other_unit": "item", "preparation": "finely chopped"},
     {"name": "Green chili", "quantity": 1, "unit": "item", "preparation": "chopped"},
     {"name": "Oil", "quantity": 2, "unit": "tbsp"},
     {"name": "Cumin seeds", "quantity": 0.5, "unit": "tsp"},
     {"name": "Asafoetida", "quantity": 0.25, "unit": "tsp"},
     {"name": "Turmeric", "quantity": 0.25, "unit": "tsp"},
     {"name": "Ground coriander", "quantity": 1, "unit": "tsp"},
     {"name": "Garam masala", "quantity": 0.5, "unit": "tsp"},
     {"name": "Salt"},
     {"name": "Cilantro", "quantity": 10, "unit": "g", "preparation": "chopped", "is_optional": true}],
   "steps": [
     "Heat the oil and let the cumin crackle in it. Add the asafoetida, green chili and bell pepper, and fry for 3 minutes.",
     "Add the tomatoes, turmeric, coriander and salt. Cook for 4 minutes, until soft.",
     "Stir in the paneer and garam masala and cook for 2 minutes. Any longer makes it chewy.",
     "Scatter cilantro over it and eat with toast or roti."]},
  {"id": "c0000000-0000-4000-8000-000000000052", "title": "Paneer tikka", "summary": "Spiced paneer and peppers, browned in a hot oven.", "cuisine": "Indian", "meal_types": ["dinner", "snack"], "difficulty": "easy", "prep_minutes": 20, "cook_minutes": 15, "servings": 3, "vessel": "plate",
   "ingredients": [
     {"name": "Paneer", "quantity": 300, "unit": "g", "preparation": "in 3 cm cubes"},
     {"name": "Bell pepper", "quantity": 300, "unit": "g", "other_quantity": 2, "other_unit": "item", "preparation": "in squares"},
     {"name": "Plain yogurt", "quantity": 120, "unit": "g", "preparation": "thick"},
     {"name": "Chickpea flour", "quantity": 20, "unit": "g"},
     {"name": "Lemon", "quantity": 0.5, "unit": "item", "preparation": "juiced"},
     {"name": "Carom seeds", "quantity": 0.25, "unit": "tsp"},
     {"name": "Dry ginger", "quantity": 0.5, "unit": "tsp"},
     {"name": "Turmeric", "quantity": 0.25, "unit": "tsp"},
     {"name": "Chili powder", "quantity": 1, "unit": "tsp"},
     {"name": "Ground coriander", "quantity": 1, "unit": "tsp"},
     {"name": "Garam masala", "quantity": 1, "unit": "tsp"},
     {"name": "Oil", "quantity": 2, "unit": "tbsp"},
     {"name": "Salt"}],
   "steps": [
     "Heat the oven to 230 °C. Toast the chickpea flour in a dry pan for 2 minutes, until it smells nutty.",
     "Mix it with the yogurt, lemon, spices, salt and half the oil. Fold in the paneer and peppers and leave them for 10 minutes.",
     "Spread them on a lined tray and drizzle with the rest of the oil.",
     "Bake for 12 to 15 minutes, until the edges brown. Serve with lemon."]},
  {"id": "c0000000-0000-4000-8000-000000000053", "title": "Creamy tomato pasta, no onion or garlic", "summary": "Tomato, basil and cream, with a little sweetness from the pepper.", "cuisine": "Italian", "meal_types": ["lunch", "dinner"], "difficulty": "easy", "prep_minutes": 5, "cook_minutes": 20, "servings": 3, "vessel": "bowl",
   "ingredients": [
     {"name": "Pasta", "quantity": 300, "unit": "g"},
     {"name": "Crushed tomatoes", "quantity": 400, "unit": "g", "other_quantity": 1, "other_unit": "item", "preparation": "1 can"},
     {"name": "Bell pepper", "quantity": 150, "unit": "g", "other_quantity": 1, "other_unit": "item", "preparation": "finely chopped"},
     {"name": "Cream", "quantity": 80, "unit": "ml"},
     {"name": "Olive oil", "quantity": 2, "unit": "tbsp"},
     {"name": "Oregano", "quantity": 1, "unit": "tsp"},
     {"name": "Chili flakes", "quantity": 0.5, "unit": "tsp"},
     {"name": "Sugar", "quantity": 0.5, "unit": "tsp"},
     {"name": "Basil", "quantity": 10, "unit": "g"},
     {"name": "Salt"}],
   "steps": [
     "Fry the bell pepper in the oil with salt for 6 minutes, until soft. Add the oregano and chili flakes.",
     "Add the tomatoes and sugar, and simmer for 10 minutes. Stir in the cream.",
     "Meanwhile, boil the pasta in salted water until just firm. Keep a cup of the water.",
     "Toss the pasta in the sauce with a splash of its water, and tear the basil over it."]},
  {"id": "c0000000-0000-4000-8000-000000000054", "title": "Vegetable fried rice, no onion or garlic", "summary": "Cold rice and crunchy vegetables in one hot pan.", "cuisine": "Chinese", "meal_types": ["lunch", "dinner"], "difficulty": "easy", "prep_minutes": 15, "cook_minutes": 25, "servings": 3, "vessel": "bowl",
   "ingredients": [
     {"name": "Rice", "quantity": 250, "unit": "g", "preparation": "cooked and cooled"},
     {"name": "Cabbage", "quantity": 150, "unit": "g", "preparation": "shredded"},
     {"name": "Bell pepper", "quantity": 150, "unit": "g", "other_quantity": 1, "other_unit": "item", "preparation": "in thin strips"},
     {"name": "Green beans", "quantity": 100, "unit": "g", "preparation": "finely sliced"},
     {"name": "Green chili", "quantity": 1, "unit": "item", "preparation": "chopped"},
     {"name": "Soy sauce", "quantity": 2, "unit": "tbsp"},
     {"name": "Oil", "quantity": 3, "unit": "tbsp"},
     {"name": "Dry ginger", "quantity": 0.25, "unit": "tsp"},
     {"name": "Black pepper", "quantity": 1, "unit": "tsp"},
     {"name": "Salt"}],
   "steps": [
     "Cook the rice, spread it on a tray and let it cool so the grains stay apart.",
     "Heat the oil in your widest pan until it shimmers. Fry the green beans for 2 minutes, then add the cabbage, bell pepper and chili and fry for 3 more. They should stay crisp.",
     "Add the rice, dry ginger, black pepper and soy sauce. Toss over high heat for 3 minutes.",
     "Taste it before you add salt, because the soy sauce is salty."]},
  {"id": "c0000000-0000-4000-8000-000000000055", "title": "Sheera", "summary": "Warm semolina pudding with ghee and cardamom.", "cuisine": "Indian", "meal_types": ["breakfast", "snack"], "difficulty": "easy", "prep_minutes": 5, "cook_minutes": 15, "servings": 4, "vessel": "bowl",
   "ingredients": [
     {"name": "Semolina", "quantity": 150, "unit": "g"},
     {"name": "Ghee", "quantity": 75, "unit": "g"},
     {"name": "Sugar", "quantity": 110, "unit": "g"},
     {"name": "Milk", "quantity": 450, "unit": "ml"},
     {"name": "Cardamom", "quantity": 0.5, "unit": "tsp", "preparation": "ground"},
     {"name": "Almonds", "quantity": 20, "unit": "g", "preparation": "sliced", "is_optional": true},
     {"name": "Raisins", "quantity": 20, "unit": "g", "is_optional": true}],
   "steps": [
     "Warm the milk with the sugar until the sugar dissolves.",
     "Melt the ghee in a heavy pan. Roast the semolina in it over low heat for 7 minutes, stirring all the time, until it smells nutty.",
     "Pour in the milk slowly and stand back, because it spits. Stir until it thickens and leaves the sides of the pan.",
     "Stir in the cardamom, cover, and let it rest for 3 minutes. Top with almonds and raisins."]},
  {"id": "c0000000-0000-4000-8000-000000000056", "title": "Rice kheer", "summary": "Rice simmered slowly in milk until it turns creamy.", "cuisine": "Indian", "meal_types": ["snack"], "difficulty": "easy", "prep_minutes": 5, "cook_minutes": 45, "servings": 4, "vessel": "bowl",
   "ingredients": [
     {"name": "Rice", "quantity": 60, "unit": "g", "preparation": "rinsed"},
     {"name": "Milk", "quantity": 1, "unit": "l"},
     {"name": "Sugar", "quantity": 70, "unit": "g"},
     {"name": "Cardamom", "quantity": 0.5, "unit": "tsp", "preparation": "ground"},
     {"name": "Saffron", "is_optional": true},
     {"name": "Pistachios", "quantity": 20, "unit": "g", "preparation": "chopped", "is_optional": true}],
   "steps": [
     "Bring the milk to a gentle boil in a heavy pan. Add the rice.",
     "Simmer over low heat for 35 to 40 minutes. Stir often and scrape the bottom, so it doesn't catch.",
     "When the rice is soft and the milk has thickened, stir in the sugar, cardamom and saffron. Cook for 5 more minutes.",
     "Eat it warm, or chill it. It thickens as it cools. Top with pistachios."]}
]$recipes$::jsonb) as s (recipe)
), added as (
  insert into public.recipes (
    id, title, summary, cuisine, meal_types, difficulty, prep_minutes, cook_minutes, servings, vessel, steps, source
  )
  select r.id, r.title, r.summary, r.cuisine, r.meal_types, r.difficulty, r.prep_minutes, r.cook_minutes, r.servings,
    r.vessel, r.steps, 'curated'
  from source
  cross join lateral jsonb_to_record(source.recipe) as r (
    id uuid, title text, summary text, cuisine text, meal_types public.meal_type[],
    difficulty public.recipe_difficulty, prep_minutes smallint, cook_minutes smallint, servings smallint,
    vessel text, steps text[]
  )
  returning id
)
insert into public.recipe_ingredients (
  recipe_id, position, name, quantity, unit, other_quantity, other_unit, preparation, is_optional
)
select added.id, i.position, i.name, i.quantity, i.unit, i.other_quantity, i.other_unit, i.preparation,
  coalesce(i.is_optional, false)
from source
join added on added.id = (source.recipe ->> 'id')::uuid
cross join lateral rows from (
  jsonb_to_recordset(source.recipe -> 'ingredients') as (
    name text, quantity numeric, unit public.recipe_unit, other_quantity numeric,
    other_unit public.recipe_unit, preparation text, is_optional boolean
  )
) with ordinality as i (
  name, quantity, unit, other_quantity, other_unit, preparation, is_optional, position
);
