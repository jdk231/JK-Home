export type Meal = "Breakfast" | "Lunch" | "Dinner" | "Snack";
export const MEALS: Meal[] = ["Breakfast", "Lunch", "Dinner", "Snack"];
export const DIETS = ["Everyday", "Vegetarian", "Vegan", "Pescatarian", "High protein", "Low carb", "Gluten free", "Dairy free"];
export const ALLERGENS = ["Milk", "Eggs", "Wheat", "Soy", "Peanuts", "Tree nuts", "Fish", "Shellfish", "Sesame"];
export const CATEGORIES = ["Produce", "Meat & fish", "Dairy & eggs", "Grains & bakery", "Cans & jars", "Spices & staples", "Frozen", "Other"];
export type Ingredient = { name: string; quantity: number; unit: string; price: number; category: string; original?: string; group?: string; quantityUnknown?: boolean };
export type Recipe = { id: string; title: string; description: string; meal: Meal; diets: string[]; allergens: string[]; minutes: number; servings: number; ingredients: Ingredient[]; steps: string[]; emoji: string; color: string; favorite?: boolean; source?: string; custom?: boolean; sourceGroup?: string; minutesUnknown?: boolean; servingsUnknown?: boolean; dietaryReviewNeeded?: boolean; notes?: string[]; originalText?: string; referenceImages?: {src:string;caption:string}[] };
export type PantryItem = { id: string; name: string; quantity: number; unit: string; category: string; expires: string };
export type Slot = { recipeId: string; servings: number; cooked?: boolean };
export type GroceryExtra = Ingredient & { id: string };
export type Expense = { id: string; date: string; store: string; amount: number; note: string };
export type Prefs = { budget: number; servings: number; currency: string; store: string; diet: string; allergies: string[]; excluded: string; maxMinutes: number; meals: Meal[]; usePantry: boolean; weekStart: number };
export const DEFAULT_PREFS: Prefs = { budget: 120, servings: 2, currency: "USD", store: "My grocery store", diet: "Everyday", allergies: [], excluded: "", maxMinutes: 60, meals: ["Breakfast", "Lunch", "Dinner"], usePantry: true, weekStart: 1 };
export type Cell = { value: unknown; stamp: number; actor: string };
export type Cells = Record<string, Cell>;
export type GroceryLine = Ingredient & { key: string; recipes: string[]; pantryQuantity: number; needed: number; checked: boolean };
export const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export function addDays(date: Date, count: number) { const next = new Date(date); next.setDate(next.getDate() + count); return next; }
export function startOfWeek(date: Date, day = 1) { const next = new Date(date); next.setHours(12, 0, 0, 0); next.setDate(next.getDate() - (next.getDay() - day + 7) % 7); return next; }
export const newer = (a: Cell, b?: Cell) => !b || a.stamp > b.stamp || (a.stamp === b.stamp && a.actor > b.actor);
export function mergeCells(a: Cells, b: Cells): Cells { const result = { ...a }; for (const [key, cell] of Object.entries(b)) if (newer(cell, result[key])) result[key] = cell; return result; }
export const ingredientKey = (i: Pick<Ingredient, "name" | "unit">) => `${normalize(i.name)}|${normalize(i.unit)}`;
export function resolvePrices(recipes:Recipe[],cells:Cells):Record<string,number>{
  const result:Record<string,number>={};for(const r of recipes)for(const i of r.ingredients)if(!(ingredientKey(i) in result))result[ingredientKey(i)]=i.price;
  for(const[key,c]of Object.entries(cells))if(key.startsWith("price:")&&typeof c.value==="number")result[key.slice(6)]=c.value;
  return result;
}
export const cost = (recipe: Recipe, servings = recipe.servings, prices: Record<string, number> = {}) => recipe.ingredients.reduce((sum, i) => sum + i.quantity * (prices[ingredientKey(i)] ?? i.price), 0) * servings / recipe.servings;
export function eligible(recipe: Recipe, prefs: Prefs) {
  const excluded = prefs.excluded.split(",").map(normalize).filter(Boolean);
  return !(recipe.dietaryReviewNeeded && (prefs.diet!=="Everyday" || prefs.allergies.length>0)) && (prefs.diet === "Everyday" || recipe.diets.includes(prefs.diet)) && (recipe.minutesUnknown || recipe.minutes <= prefs.maxMinutes) && !recipe.allergens.some(a => prefs.allergies.includes(a)) && !recipe.ingredients.some(i => excluded.some(e => normalize(i.name).includes(e)));
}
export const needsRecipePrices=(r:Recipe,prices:Record<string,number>={})=>r.ingredients.some(i=>i.quantityUnknown||(prices[ingredientKey(i)]??i.price)===0);
export function groceries(cells: Cells, dates: string[], recipes: Recipe[], pantry: PantryItem[], usePantry: boolean): GroceryLine[] {
  const lines = new Map<string, GroceryLine>();
  const add = (i: Ingredient, factor: number, title: string) => {
    const key = ingredientKey(i); const previous = lines.get(key);
    if (previous) { previous.quantity += i.quantity * factor; if (!previous.recipes.includes(title)) previous.recipes.push(title); }
    else lines.set(key, { ...i, key, quantity: i.quantity * factor, recipes: [title], pantryQuantity: 0, needed: 0, checked: false });
  };
  for (const day of dates) for (const meal of MEALS) {
    const slot = cells[`slot:${day}:${meal}`]?.value as Slot | null;
    const r = slot && recipes.find(r => r.id === slot.recipeId);
    if (slot && r) r.ingredients.forEach(i => add(i, slot.servings / r.servings, r.title));
  }
  for (const [key, cell] of Object.entries(cells)) if (key.startsWith(`grocery:${dates[0]}:`) && cell.value) add(cell.value as GroceryExtra, 1, "Added to list");
  const prices=resolvePrices(recipes,cells);
  return Array.from(lines.values()).map(line => {
    const pantryQuantity = usePantry ? pantry.filter(i => ingredientKey(i) === line.key && (!i.expires || i.expires >= dateKey(new Date()))).reduce((sum, i) => sum + i.quantity, 0) : 0;
    const price = prices[line.key];
    return { ...line, price: price ?? line.price, pantryQuantity, needed: Math.max(0, line.quantity - pantryQuantity), checked: !!cells[`checked:${dates[0]}:${line.key}`]?.value };
  }).sort((a,b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.name.localeCompare(b.name));
}
export function generatePlan(recipes: Recipe[], prefs: Prefs, dates: string[], cells: Cells, pantry: PantryItem[], replace = false, prices: Record<string,number> = {}): { changes: Record<string, Slot>; total: number; complete: boolean } {
  const changes: Record<string, Slot> = {}; const used = new Map<string, number>();
  const pantryNames = new Set(pantry.filter(p => !p.expires || p.expires >= dateKey(new Date())).map(p => normalize(p.name)));
  let fixed = Object.entries(cells).filter(([key,c])=>key.startsWith(`grocery:${dates[0]}:`)&&c.value).reduce((sum,[,c])=>{const i=c.value as GroceryExtra;return sum+i.quantity*(prices[ingredientKey(i)]??i.price);},0);
  const empty: { key: string; meal: Meal }[] = [];
  for (const day of dates) for (const meal of MEALS) {
    const key = `slot:${day}:${meal}`; const slot = cells[key]?.value as Slot | null; const r = slot && recipes.find(r => r.id === slot.recipeId);
    if ((!replace || !prefs.meals.includes(meal)) && r && slot) { fixed += cost(r, slot.servings,prices); used.set(r.id, (used.get(r.id) || 0) + 1); } else if(prefs.meals.includes(meal)) empty.push({ key, meal });
  }
  let total = fixed; let complete = true;
  const choices = empty.map(s => ({ ...s, options: recipes.filter(r => r.meal === s.meal && eligible(r, prefs) && !r.minutesUnknown && !r.servingsUnknown && !needsRecipePrices(r,prices)) }));
  for (let index = 0; index < choices.length; index++) {
    const { key, options } = choices[index];
    if (!options.length) { complete = false; continue; }
    const reserve = choices.slice(index + 1).reduce((s,c) => s + (c.options.length ? Math.min(...c.options.map(r => cost(r, prefs.servings,prices))) : 0), 0);
    const candidates = options.filter(r => total + cost(r, prefs.servings,prices) + reserve <= prefs.budget + .001);
    if (!candidates.length) { complete = false; continue; }
    const ranked = candidates.map(r => ({ r, score: (used.get(r.id) || 0) * 10 + cost(r, prefs.servings,prices) * .15 - (prefs.usePantry ? r.ingredients.filter(i => pantryNames.has(normalize(i.name))).length * .4 : 0) + Math.random() * 2 }));
    ranked.sort((a,b) => a.score - b.score); const r = ranked[0].r;
    changes[key] = { recipeId: r.id, servings: prefs.servings }; total += cost(r, prefs.servings,prices); used.set(r.id, (used.get(r.id) || 0) + 1);
  }
  return { changes, total, complete };
}
