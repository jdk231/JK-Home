import { STARTER_RECIPES } from './recipes';
import { addDays,dateKey,type Cells,type Recipe,type Slot } from './model';
/** Meal slots have a date but no time; show them in the all-day row. */
export function mealEvents(cells:Cells) {
  const recipes=new Map(STARTER_RECIPES.map(recipe=>[recipe.id,recipe]));
  for(const [key,cell] of Object.entries(cells)) if(key.startsWith('recipe:')) {
    if(cell.value) recipes.set(key.slice(7),cell.value as Recipe); else recipes.delete(key.slice(7));
  }
  return Object.entries(cells).flatMap(([key,cell])=>{
    const match=/^slot:(\d{4}-\d{2}-\d{2}):(Breakfast|Lunch|Dinner|Snack)(:side:[^:]+)?$/.exec(key);
    if(!match||!cell.value)return [];
    const slot=cell.value as Slot,recipe=recipes.get(slot.recipeId);if(!recipe)return [];
    const day=match[1];
    return [{id:`meal:${key}`,calendarId:'planned-meals',title:match[2]+(match[3]?" side":"")+" · "+recipe.title,start:day,end:dateKey(addDays(new Date(`${day}T12:00:00`),1)),allDay:true,readOnly:true,recipeId:recipe.id}];
  });
}
