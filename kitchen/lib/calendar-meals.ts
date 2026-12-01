import { STARTER_RECIPES } from './recipes';
import { addDays, dateKey, type Cells, type Meal, type Recipe, type Slot } from './model';
export type MealTarget = { day: string; meal: Meal; sideId?: string };
export type MealCalendarEvent = {
  id: string;
  calendarId: 'planned-meals';
  title: string;
  start: string;
  end: string;
  allDay: true;
  readOnly: true;
  recipeId: string;
  slotKey: string;
  mealTarget: MealTarget;
  meal: Meal;
  isSide: boolean;
  servings: number;
  servingsUnknown: boolean;
  cooked: boolean;
  recipeTitle: string;
};
/** Meal slots have a date but no time; show them in the all-day row. */
export function mealEvents(cells: Cells): MealCalendarEvent[] {
  const recipes = new Map(STARTER_RECIPES.map(recipe => [recipe.id, recipe]));
  for (const [key, cell] of Object.entries(cells)) if (key.startsWith('recipe:')) {
    if (cell.value) recipes.set(key.slice(7), cell.value as Recipe); else recipes.delete(key.slice(7));
  }
  return Object.entries(cells).flatMap(([key, cell]) => {
    const match = /^slot:(\d{4}-\d{2}-\d{2}):(Breakfast|Lunch|Dinner|Snack)(:side:[^:]+)?$/.exec(key);
    if (!match || !cell.value) return [];
    const slot = cell.value as Slot, recipe = recipes.get(slot.recipeId); if (!recipe) return [];
    const day = match[1], meal = match[2] as Meal, sideId = match[3]?.slice(':side:'.length);
    const mealTarget: MealTarget = sideId ? { day, meal, sideId } : { day, meal };
    return [{
      id: `meal:${key}`,
      calendarId: 'planned-meals',
      title: meal + (sideId ? " side" : "") + " · " + recipe.title,
      start: day,
      end: dateKey(addDays(new Date(`${day}T12:00:00`), 1)),
      allDay: true,
      readOnly: true,
      recipeId: recipe.id,
      slotKey: key,
      mealTarget,
      meal,
      isSide: Boolean(sideId),
      servings: slot.servings,
      servingsUnknown: Boolean(recipe.servingsUnknown),
      cooked: Boolean(slot.cooked),
      recipeTitle: recipe.title,
    }];
  });
}
