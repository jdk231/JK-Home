export type Meal = "Breakfast" | "Lunch" | "Dinner" | "Snack";
export const MEALS: Meal[] = ["Breakfast", "Lunch", "Dinner", "Snack"];
export const RECIPE_TYPES = [...MEALS, "Side"] as const;
export const isSideRecipe = (r: Recipe) => r.meal === "Side" || /^(Sides|Vegetables)(\/|$)/i.test(r.sourceGroup || "");
export const originalServings = (r: Recipe) => r.servingsUnknown ? 1 : r.servings;
export const DIETS = ["Everyday", "Vegetarian", "Vegan", "Pescatarian", "High protein", "Low carb", "Gluten free", "Dairy free"];
export const ALLERGENS = ["Milk", "Eggs", "Wheat", "Soy", "Peanuts", "Tree nuts", "Fish", "Shellfish", "Sesame"];
export const CATEGORIES = ["Produce", "Meat & fish", "Dairy & eggs", "Grains & bakery", "Cans & jars", "Spices & staples", "Frozen", "Household", "Other"];
export type Ingredient = { name: string; quantity: number; unit: string; price: number; category: string; original?: string; group?: string; quantityUnknown?: boolean };
export type Recipe = { id: string; title: string; description: string; meal: Meal | "Side"; diets: string[]; allergens: string[]; minutes: number; servings: number; ingredients: Ingredient[]; steps: string[]; emoji: string; color: string; favorite?: boolean; source?: string; custom?: boolean; sourceGroup?: string; minutesUnknown?: boolean; servingsUnknown?: boolean; dietaryReviewNeeded?: boolean; notes?: string[]; originalText?: string; referenceImages?: {src:string;caption:string}[] };
export type PantryItem = { id: string; name: string; quantity: number; unit: string; category: string; expires: string };
export type Slot = { recipeId: string; servings: number; cooked?: boolean };
export type GroceryExtra = Ingredient & { id: string };
export type Expense = { id: string; date: string; store: string; amount: number; note: string };
export type Prefs = { budget: number; servings: number; portionMode: "recipe" | "household"; currency: string; store: string; diet: string; allergies: string[]; excluded: string; maxMinutes: number; meals: Meal[]; usePantry: boolean; weekStart: number };
export const DEFAULT_PREFS: Prefs = { budget: 120, servings: 2, portionMode: "recipe", currency: "USD", store: "My grocery store", diet: "Everyday", allergies: [], excluded: "", maxMinutes: 60, meals: ["Breakfast", "Lunch", "Dinner"], usePantry: true, weekStart: 1 };
export type Cell = { value: unknown; stamp: number; actor: string };
export type Cells = Record<string, Cell>;
export type GroceryLine = Ingredient & { key: string; recipes: string[]; pantryQuantity: number; needed: number; checked: boolean; extraKeys: string[]; general: boolean };
export type ShoppingEdit = { name?: string; quantity?: number; unit?: string; price?: number; category?: string; removed?: boolean };
export const shoppingEditKey = (line: GroceryLine, week: string) => 'shopping:' + (line.general ? 'general' : week) + ':' + line.key;
export const shoppingCheckKey = (line: GroceryLine, week: string) => 'checked:' + (line.general ? 'general' : week) + ':' + line.key;
export function removeShoppingLines(cells: Cells, lines: GroceryLine[], week: string): Record<string, unknown> {
  const changes: Record<string, unknown> = {};
  const clearIfPresent = (key: string) => {
    if (cells[key]?.value !== undefined && cells[key]?.value !== null) changes[key] = null;
  };
  for (const line of lines) {
    const fromRecipe = line.recipes.some(r => r !== "Added to list");
    for (const extraKey of line.extraKeys) changes[extraKey] = null;
    clearIfPresent(`checked:general:${line.key}`);
    clearIfPresent(`checked:${week}:${line.key}`);
    if (fromRecipe) {
      clearIfPresent(`shopping:general:${line.key}`);
      changes[`shopping:${week}:${line.key}`] = { removed: true };
    } else {
      clearIfPresent(`shopping:general:${line.key}`);
      clearIfPresent(`shopping:${week}:${line.key}`);
    }
  }
  return changes;
}
export function addGeneralShoppingItem(cells: Cells, item: GroceryExtra, week: string): Record<string, unknown> {
  const key = ingredientKey(item);
  const changes: Record<string, unknown> = { [`grocery:general:${item.id}`]: item };
  if ((cells[`shopping:general:${key}`]?.value as ShoppingEdit | null)?.removed) changes[`shopping:general:${key}`] = null;
  if ((cells[`shopping:${week}:${key}`]?.value as ShoppingEdit | null)?.removed) changes[`shopping:${week}:${key}`] = null;
  if (cells[`checked:general:${key}`]?.value) changes[`checked:general:${key}`] = false;
  if (cells[`checked:${week}:${key}`]?.value) changes[`checked:${week}:${key}`] = false;
  return changes;
}
export function mealEntries(cells: Cells, day: string, meal: Meal) {
 const main='slot:'+day+':'+meal;
 return Object.entries(cells).filter(([key,c])=>c.value&&(key===main||key.startsWith(main+':side:'))).map(([key,c])=>({key,slot:c.value as Slot})).sort((a,b)=>Number(a.key!==main)-Number(b.key!==main)||a.key.localeCompare(b.key));
}
export function clearMealWeek(cells:Cells,dates:string[]) {
 return Object.fromEntries(dates.flatMap(day=>MEALS.flatMap(meal=>mealEntries(cells,day,meal).map(({key})=>[key,null]))));
}
export function copyMealWeek(cells:Cells,dates:string[],meals:Meal[]) {
 const changes:Record<string,Slot>={};
 for(const day of dates)for(const meal of meals)if(!mealEntries(cells,day,meal).length){
  const previous=dateKey(addDays(new Date(day+'T12:00:00'),-7));
  for(const{key,slot}of mealEntries(cells,previous,meal))changes[key.replace(previous,day)]={...slot,cooked:false};
 }
 return changes;
}
export const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export function addDays(date: Date, count: number) { const next = new Date(date); next.setDate(next.getDate() + count); return next; }
export function startOfWeek(date: Date, day = 1) { const next = new Date(date); next.setHours(12, 0, 0, 0); next.setDate(next.getDate() - (next.getDay() - day + 7) % 7); return next; }
export type PlanWeekOption = { start: Date; weekStart: string; offset: number; dates: string[] };
export function weekOffsetLabel(offset: number, span = 1) {
  if (span > 1) return offset === 0 ? "This & next week" : offset === 1 ? "Next 2 weeks" : `${span} weeks`;
  if (offset === 0) return "This week";
  if (offset === 1) return "Next week";
  if (offset === -1) return "Last week";
  return offset > 1 ? `In ${offset} weeks` : `${-offset} weeks ago`;
}
export function planWeekOptions(anchorWeekStart: Date, currentWeekStart: Date, weekCount = 4, includeDay?: string, weekStartDay = 1): PlanWeekOption[] {
  const seen = new Map<string, PlanWeekOption>();
  const pushWeek = (start: Date) => {
    const normalized = startOfWeek(start, weekStartDay);
    const weekStart = dateKey(normalized);
    if (seen.has(weekStart)) return;
    const offset = Math.round((normalized.getTime() - currentWeekStart.getTime()) / (7 * 86_400_000));
    seen.set(weekStart, { start: normalized, weekStart, offset, dates: Array.from({ length: 7 }, (_, i) => dateKey(addDays(normalized, i))) });
  };
  for (let i = 0; i < weekCount; i++) pushWeek(addDays(anchorWeekStart, i * 7));
  if (includeDay && /^\d{4}-\d{2}-\d{2}$/.test(includeDay)) pushWeek(new Date(`${includeDay}T12:00:00`));
  return Array.from(seen.values()).sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}
export const newer = (a: Cell, b?: Cell) => !b || a.stamp > b.stamp || (a.stamp === b.stamp && a.actor > b.actor);
export function mergeCells(a: Cells, b: Cells): Cells { const result = { ...a }; for (const [key, cell] of Object.entries(b)) if (newer(cell, result[key])) result[key] = cell; return result; }
export const ingredientKey = (i: Pick<Ingredient, "name" | "unit">) => `${normalize(i.name)}|${normalize(i.unit)}`;
export function resolvePrices(recipes:Recipe[],cells:Cells):Record<string,number>{
  const result:Record<string,number>={};for(const r of recipes)for(const i of r.ingredients)if(!(ingredientKey(i) in result))result[ingredientKey(i)]=i.price;
  for(const[key,c]of Object.entries(cells))if(key.startsWith("price:")&&typeof c.value==="number")result[key.slice(6)]=c.value;
  return result;
}
export const cost = (recipe: Recipe, servings = originalServings(recipe), prices: Record<string, number> = {}) => recipe.ingredients.reduce((sum, i) => sum + i.quantity * (prices[ingredientKey(i)] ?? i.price), 0) * servings / originalServings(recipe);
export function eligible(recipe: Recipe, prefs: Prefs) {
  const excluded = prefs.excluded.split(",").map(normalize).filter(Boolean);
  return !(recipe.dietaryReviewNeeded && (prefs.diet!=="Everyday" || prefs.allergies.length>0)) && (prefs.diet === "Everyday" || recipe.diets.includes(prefs.diet)) && (recipe.minutesUnknown || recipe.minutes <= prefs.maxMinutes) && !recipe.allergens.some(a => prefs.allergies.includes(a)) && !recipe.ingredients.some(i => excluded.some(e => normalize(i.name).includes(e)));
}
export const needsRecipePrices=(r:Recipe,prices:Record<string,number>={})=>r.ingredients.some(i=>i.quantityUnknown||(prices[ingredientKey(i)]??i.price)===0);
export function groceries(cells: Cells, dates: string[], recipes: Recipe[], pantry: PantryItem[], usePantry: boolean): GroceryLine[] {
 const lines=new Map<string,GroceryLine>();
 const add=(i:Ingredient,factor:number,title:string,extraKey?:string)=>{
  const key=ingredientKey(i),previous=lines.get(key),general=!!extraKey?.startsWith('grocery:general:');
  if(previous){previous.quantity+=i.quantity*factor;if(!previous.recipes.includes(title))previous.recipes.push(title);if(extraKey)previous.extraKeys.push(extraKey);previous.general ||= general;}
  else lines.set(key,{...i,key,quantity:i.quantity*factor,recipes:[title],pantryQuantity:0,needed:0,checked:false,extraKeys:extraKey?[extraKey]:[],general});
 };
 for(const day of dates)for(const meal of MEALS)for(const {slot} of mealEntries(cells,day,meal)){
  const r=recipes.find(r=>r.id===slot.recipeId);if(r)r.ingredients.forEach(i=>add(i,slot.servings/originalServings(r),r.title));
 }
 for(const[key,cell]of Object.entries(cells))if(cell.value&&(key.startsWith('grocery:general:')||key.startsWith('grocery:'+dates[0]+':')))add(cell.value as GroceryExtra,1,'Added to list',key);
 const prices=resolvePrices(recipes,cells);
 return Array.from(lines.values()).flatMap(line=>{
  const override=cells[shoppingEditKey(line,dates[0])]?.value as ShoppingEdit|null;
  if(override?.removed)return [];
  const item={...line,...override};
  const pantryQuantity=usePantry&&item.category!=='Household'?pantry.filter(i=>ingredientKey(i)===ingredientKey(item)&&(!i.expires||i.expires>=dateKey(new Date()))).reduce((sum,i)=>sum+i.quantity,0):0;
  return [{...item,quantity:line.quantity,price:override?.price??prices[line.key]??line.price,pantryQuantity,needed:override?.quantity??Math.max(0,line.quantity-pantryQuantity),checked:!!cells[shoppingCheckKey(line,dates[0])]?.value}];
 }).sort((a,b)=>CATEGORIES.indexOf(a.category)-CATEGORIES.indexOf(b.category)||a.name.localeCompare(b.name));
}
export function generatePlan(recipes: Recipe[], prefs: Prefs, dates: string[], cells: Cells, pantry: PantryItem[], replace = false, prices: Record<string,number> = {}): { changes: Record<string, Slot>; total: number; complete: boolean } {
  const changes: Record<string, Slot> = {}; const used = new Map<string, number>();
  const amount = (r:Recipe) => prefs.portionMode === "household" ? prefs.servings : originalServings(r);
  const pantryNames = new Set(pantry.filter(p => !p.expires || p.expires >= dateKey(new Date())).map(p => normalize(p.name)));
  const extras=Object.fromEntries(Object.entries(cells).filter(([key])=>!key.startsWith('slot:')));
  let fixed=groceries(extras,dates,recipes,[],false).reduce((sum,line)=>sum+line.needed*((cells[shoppingEditKey(line,dates[0])]?.value as ShoppingEdit)?.price??prices[line.key]??line.price),0);
  for(const day of dates)for(const meal of MEALS)for(const{key,slot}of mealEntries(cells,day,meal))if(key.includes(':side:')){const r=recipes.find(r=>r.id===slot.recipeId);if(r)fixed+=cost(r,slot.servings,prices);}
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
    const reserve = choices.slice(index + 1).reduce((s,c) => s + (c.options.length ? Math.min(...c.options.map(r => cost(r, amount(r),prices))) : 0), 0);
    const candidates = options.filter(r => total + cost(r, amount(r),prices) + reserve <= prefs.budget + .001);
    if (!candidates.length) { complete = false; continue; }
    const ranked = candidates.map(r => ({ r, score: (used.get(r.id) || 0) * 10 + cost(r, amount(r),prices) * .15 - (prefs.usePantry ? r.ingredients.filter(i => pantryNames.has(normalize(i.name))).length * .4 : 0) + Math.random() * 2 }));
    ranked.sort((a,b) => a.score - b.score); const r = ranked[0].r;
    changes[key] = { recipeId: r.id, servings: amount(r) }; total += cost(r, amount(r),prices); used.set(r.id, (used.get(r.id) || 0) + 1);
  }
  return { changes, total, complete };
}
