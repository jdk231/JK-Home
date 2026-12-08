import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DEFAULT_PREFS,groceries,generatePlan,originalServings,mealEntries,copyMealWeek,clearMealWeek,shoppingEditKey,shoppingCheckKey,removeShoppingLines,addGeneralShoppingItem,type Cells,type Recipe} from '../lib/model';
import {STARTER_RECIPES} from '../lib/recipes';
import {mealEvents} from '../lib/calendar-meals';
import {backupValues} from '../lib/backup';
import {fromJsonLD,textToRecipe} from '../lib/import-recipe';
import {cellValueSchema} from '../lib/validation';
const day='2026-11-16',dates=[day],cell=(value:unknown)=>({value,stamp:1,actor:'test'});
const main:Recipe={...STARTER_RECIPES[0],id:'main',meal:'Dinner',servings:6,ingredients:[{name:'chicken breasts thinly sliced into strips',quantity:3,unit:'lb',price:4,category:'Meat & fish'}]};
const side:Recipe={...STARTER_RECIPES[1],id:'side',meal:'Side',servings:4,ingredients:[{name:'potatoes',quantity:8,unit:'each',price:1,category:'Produce'}]};
const base:Cells={['slot:'+day+':Dinner']:cell({recipeId:main.id,servings:6}),['slot:'+day+':Dinner:side:one']:cell({recipeId:side.id,servings:4}),['slot:'+day+':Dinner:side:two']:cell({recipeId:side.id,servings:2}),'recipe:main':cell(main),'recipe:side':cell(side)};
test('main and multiple independent sides scale correctly in shopping and appear on the calendar',()=>{
 assert.equal(mealEntries(base,day,'Dinner').length,3);
 const list=groceries(base,dates,[main,side],[],false);
 assert.equal(list.find(i=>i.name.startsWith('chicken'))?.needed,3);
 assert.equal(list.find(i=>i.name==='potatoes')?.needed,12);
 const events=mealEvents(base);assert.equal(events.length,3);assert.equal(new Set(events.map(e=>e.id)).size,3);assert.equal(events.filter(e=>e.title.startsWith('Dinner side')).length,2);
 const removed={...base,['slot:'+day+':Dinner:side:one']:cell(null)};
 assert.equal(groceries(removed,dates,[main,side],[],false).find(i=>i.name==='potatoes')?.needed,4);
 assert.equal((base['slot:'+day+':Dinner'].value as {recipeId:string}).recipeId,'main');
});
test('original recipe quantities are the planning default and household scaling remains an explicit choice',()=>{
 assert.equal(originalServings(main),6);assert.equal(originalServings({...main,servings:2,servingsUnknown:true}),1);
 const prefs={...DEFAULT_PREFS,meals:['Dinner'] as const,budget:1000};
 const full=generatePlan([main],{...prefs,meals:[...prefs.meals]},dates,{},[]);
 assert.equal(Object.values(full.changes)[0].servings,6);assert.equal(full.total,12);
 const scaled=generatePlan([main],{...prefs,meals:[...prefs.meals],portionMode:'household',servings:2},dates,{},[]);
 assert.equal(Object.values(scaled.changes)[0].servings,2);assert.equal(scaled.total,4);
 const withSides=generatePlan([main,side],{...prefs,meals:[...prefs.meals]},dates,base,[]);
 assert.equal(withSides.total,24);assert.equal(Object.keys(withSides.changes).length,0);
});
test('shopping name edits leave the recipe intact and quantities continue following plan changes',()=>{
 let list=groceries(base,dates,[main,side],[],false);const chicken=list.find(i=>i.name.startsWith('chicken'))!;
 const key=shoppingEditKey(chicken,day);
 const cells={...base,[key]:cell({name:'chicken breasts'})};
 list=groceries(cells,dates,[main,side],[],false);assert.equal(list.find(i=>i.key===chicken.key)?.name,'chicken breasts');
 assert.equal(main.ingredients[0].name,'chicken breasts thinly sliced into strips');
 cells['slot:'+day+':Dinner']=cell({recipeId:'main',servings:12});
 assert.equal(groceries(cells,dates,[main,side],[],false).find(i=>i.key===chicken.key)?.needed,6);
 cells[key]=cell({name:'chicken breasts',quantity:5,unit:'packs',price:7,category:'Other'});
 const edited=groceries(cells,dates,[main,side],[],false).find(i=>i.key===chicken.key)!;
 assert.equal(edited.needed,5);assert.equal(edited.unit,'packs');assert.equal(edited.price,7);assert.equal(edited.category,'Other');
 cells[key]=cell(null);assert.equal(groceries(cells,dates,[main,side],[],false).find(i=>i.key===chicken.key)?.name,main.ingredients[0].name);
});
test('general household items persist across weeks with edits, checked state, and removals',()=>{
 const cells:Cells={'grocery:general:soap':cell({id:'soap',name:'dish soap',quantity:2,unit:'bottles',price:3,category:'Household'})};
 const item=groceries(cells,dates,[],[],true)[0];
 cells[shoppingCheckKey(item,day)]=cell(true);cells[shoppingEditKey(item,day)]=cell({name:'unscented dish soap'});
 const later=groceries(cells,['2026-11-23'],[],[],true)[0];
 assert.equal(later.name,'unscented dish soap');assert.equal(later.checked,true);assert.equal(later.needed,2);
 cells[shoppingEditKey(item,day)]=cell({removed:true});assert.equal(groceries(cells,dates,[],[],true).length,0);
});
test('side plans and shopping edits survive schema validation and backup restore',()=>{
 const cells={...base,'shopping:general:soap|each':cell({name:'soap',quantity:2,category:'Household'})};
 const values=backupValues({app:'J&K Home',version:1,cells});
 assert.deepEqual(values['slot:'+day+':Dinner:side:one'],base['slot:'+day+':Dinner:side:one'].value);
 assert.deepEqual(values['shopping:general:soap|each'],cells['shopping:general:soap|each'].value);
 assert.equal(cellValueSchema('shopping:x').safeParse({quantity:0}).success,false);
 assert.equal(cellValueSchema('shopping:x').safeParse({name:''}).success,false);
});
test('missing or ambiguous recipe yield stays a batch and explicit yields remain usable',()=>{
 const json=(recipeYield?:string)=>'<script type="application/ld+json">'+JSON.stringify({'@type':'Recipe',name:'Test',recipeYield,recipeIngredient:['3 lb chicken'],recipeInstructions:['Cook.']})+'</script>';
 for(const yieldText of [undefined,'2 loaves','about four servings']){const r=fromJsonLD(json(yieldText))!;assert.equal(r.servings,1);assert.equal(r.servingsUnknown,true);}
 assert.equal(fromJsonLD(json('6 servings'))!.servings,6);
 const pasted=textToRecipe('Test\nServes: 6\nIngredients\n3 lb chicken\nInstructions\nCook.');assert.equal(pasted.servings,6);assert.equal(pasted.ingredients?.length,1);
 const missing=textToRecipe('Test\nIngredients\n3 lb chicken\nInstructions\nCook.');assert.equal(missing.servings,1);assert.equal(missing.servingsUnknown,true);
});

test('copy and clear week include side-only meals without overwriting populated destinations',()=>{
 const later=['2026-11-23'];
 const copy=copyMealWeek(base,later,['Dinner']);
 assert.equal(Object.keys(copy).length,3);
 assert.equal(copy['slot:2026-11-23:Dinner:side:one'].recipeId,'side');
 const populated={...base,'slot:2026-11-23:Dinner:side:already':cell({recipeId:'side',servings:1})};
 assert.deepEqual(copyMealWeek(populated,later,['Dinner']),{});
 assert.equal(Object.keys(clearMealWeek(base,dates)).length,3);
});
test('half batches and shopping removals have accurate quantities and generation budgets',()=>{
 const unknown={...side,servings:2,servingsUnknown:true};
 const cells:Cells={['slot:'+day+':Dinner:side:half']:cell({recipeId:'side',servings:.5})};
 assert.equal(cellValueSchema('slot:x').safeParse(cells['slot:'+day+':Dinner:side:half'].value).success,true);
 assert.equal(groceries(cells,dates,[unknown],[],false)[0].needed,4);
 const extras:Cells={'grocery:general:soap':cell({id:'soap',name:'soap',quantity:10,unit:'each',price:100,category:'Household'})};
 const line=groceries(extras,dates,[],[],false)[0];extras[shoppingEditKey(line,day)]=cell({removed:true});
 const result=generatePlan([main],{...DEFAULT_PREFS,meals:['Dinner'],budget:12},dates,extras,[]);
 assert.equal(result.complete,true);assert.equal(result.total,12);
});
test('deleting checked shopping items cleanly removes general, recipe, and hybrid items and allows re-adding',()=>{
 const apply=(state:Cells,changes:Record<string,unknown>):Cells=>{
  const next:Cells={...state};
  for(const[k,v]of Object.entries(changes)){
   assert.equal(cellValueSchema(k).safeParse(v).success,true,`schema failed for ${k}`);
   next[k]=cell(v);
  }
  return next;
 };
 let state:Cells={
  ...base,
  'grocery:general:towels':cell({id:'towels',name:'paper towels',quantity:2,unit:'rolls',price:4,category:'Household'}),
  'grocery:general:potatoes':cell({id:'potatoes',name:'potatoes',quantity:3,unit:'each',price:1,category:'Produce'}),
 };
 let list=groceries(state,dates,[main,side],[],false);
 const towels=list.find(i=>i.name==='paper towels')!;
 const chicken=list.find(i=>i.name.startsWith('chicken'))!;
 const potatoes=list.find(i=>i.name==='potatoes')!;
 state=apply(state,{
  [shoppingCheckKey(towels,day)]:true,
  [shoppingCheckKey(chicken,day)]:true,
  [shoppingCheckKey(potatoes,day)]:true,
 });
 list=groceries(state,dates,[main,side],[],false);
 const checked=list.filter(i=>i.checked);
 assert.equal(checked.length,3);
 state=apply(state,removeShoppingLines(state,checked,day));
 // All three deleted from this week's shopping list; meal plan and recipes stay intact.
 assert.equal(groceries(state,dates,[main,side],[],false).length,0);
 assert.equal(state['grocery:general:towels'].value,null);
 assert.equal(state['grocery:general:potatoes'].value,null);
 assert.ok(state['recipe:main'].value);
 assert.ok(state['slot:'+day+':Dinner'].value);
 // Next week has no leftover general items or tombstones blocking recipes.
 const nextWeek=['2026-11-23'];
 const nextWeekState:Cells={...state,['slot:2026-11-23:Dinner']:cell({recipeId:side.id,servings:4})};
 const nextList=groceries(nextWeekState,nextWeek,[main,side],[],false);
 assert.equal(nextList.length,1);
 assert.equal(nextList[0].name,'potatoes');
 assert.equal(nextList[0].needed,8);
 assert.equal(nextList[0].checked,false);
 // Re-adding a previously deleted or legacy-removed general item shows up fresh and unchecked.
 state=apply(state,{'shopping:general:paper towels|rolls':{removed:true},'checked:general:paper towels|rolls':true});
 state=apply(state,addGeneralShoppingItem(state,{id:'towels2',name:'paper towels',quantity:1,unit:'rolls',price:4,category:'Household'},day));
 const readded=groceries(state,dates,[main,side],[],false);
 assert.equal(readded.length,1);
 assert.equal(readded[0].name,'paper towels');
 assert.equal(readded[0].checked,false);
});
