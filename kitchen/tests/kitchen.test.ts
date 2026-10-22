import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_PREFS, generatePlan, groceries, mergeCells, cost, type Cells, type PantryItem } from "../lib/model";
import { STARTER_RECIPES } from "../lib/recipes";
import { recipeSchema, cellValueSchema } from "../lib/validation";
import { fromJsonLD, parseIngredient, textToRecipe } from "../lib/import-recipe";
const cell=(value:unknown,stamp=1,actor="a")=>({value,stamp,actor});
const dates=["2026-10-19","2026-10-20","2026-10-21","2026-10-22","2026-10-23","2026-10-24","2026-10-25"];
test("every original starter recipe validates and has priced ingredients",()=>{assert.equal(STARTER_RECIPES.length,38);for(const r of STARTER_RECIPES){assert.equal(recipeSchema.safeParse(r).success,true,r.title);assert.ok(cost(r)>0,r.title);}});
test("groceries aggregate ingredients, scale servings, use exact units, and ignore expired pantry",()=>{
 const r=STARTER_RECIPES[0];const cells:Cells={[`slot:${dates[0]}:Breakfast`]:cell({recipeId:r.id,servings:4}),[`slot:${dates[1]}:Breakfast`]:cell({recipeId:r.id,servings:2}),"price:oats|g":cell(.01)};
 const pantry:PantryItem[]=[{id:"a",name:"oats",quantity:50,unit:"g",category:"Grains & bakery",expires:"2999-01-01"},{id:"b",name:"oats",quantity:900,unit:"g",category:"Grains & bakery",expires:"2000-01-01"},{id:"c",name:"oats",quantity:10,unit:"kg",category:"Grains & bakery",expires:""}];
 const oats=groceries(cells,dates,STARTER_RECIPES,pantry,true).find(i=>i.name==="oats")!;assert.equal(oats.quantity,300);assert.equal(oats.needed,250);assert.equal(oats.price,.01);assert.equal(oats.recipes.length,1);
 assert.equal(groceries(cells,dates,STARTER_RECIPES,pantry,false).find(i=>i.name==="oats")!.needed,300);
});
test("planner respects budget, overrides, allergies, exclusions, existing meals and hidden meal costs",()=>{
 const prefs={...DEFAULT_PREFS,budget:90,allergies:["Peanuts","Tree nuts"],excluded:"mushrooms",maxMinutes:45};
 for(let n=0;n<15;n++){
 const out=generatePlan(STARTER_RECIPES,prefs,dates,{},[],false,{"rice|g":.025});assert.equal(out.complete,true);assert.equal(Object.keys(out.changes).length,21);assert.ok(out.total<=90);
 for(const slot of Object.values(out.changes)){const r=STARTER_RECIPES.find(r=>r.id===slot.recipeId)!;assert.ok(!r.allergens.some(a=>prefs.allergies.includes(a)));assert.ok(!r.ingredients.some(i=>i.name==="mushrooms"));assert.ok(r.minutes<=45);}
 }
 const hidden=STARTER_RECIPES.find(r=>r.meal==="Dinner")!;const cells:Cells={[`slot:${dates[0]}:Dinner`]:cell({recipeId:hidden.id,servings:2})};
 const result=generatePlan(STARTER_RECIPES,{...prefs,meals:["Breakfast"],budget:30},dates,cells,[]);assert.ok(result.total>=cost(hidden));assert.ok(!result.changes[`slot:${dates[0]}:Dinner`]);
 const impossible=generatePlan(STARTER_RECIPES,{...prefs,budget:1},dates,{},[]);assert.equal(impossible.complete,false);assert.ok(impossible.total<=1);
});
test("offline edits merge per item and tombstones prevent deleted records from returning",()=>{
 const a:Cells={"pref:budget":cell(120,4),"pantry:a":cell(null,8)};const b:Cells={"pref:budget":cell(100,3),"pantry:a":cell({name:"old"},7),"pref:store":cell("Aldi",5)};
 const merged=mergeCells(a,b);assert.equal(merged["pref:budget"].value,120);assert.equal(merged["pantry:a"].value,null);assert.equal(merged["pref:store"].value,"Aldi");assert.deepEqual(mergeCells(a,b),mergeCells(b,a));
});
test("recipe imports handle fractions, sections and nested structured data",()=>{
 assert.equal(parseIngredient("1 1/2 cups oats").quantity,1.5);assert.equal(parseIngredient("½ tbsp olive oil").quantity,.5);assert.equal(parseIngredient("3/4 cup rice").quantity,.75);
 const pasted=textToRecipe("My oats\nIngredients\n100 g oats\n200 ml milk\nInstructions\nMix together.\nLeave overnight.");assert.equal(pasted.ingredients!.length,2);assert.equal(pasted.steps!.length,2);
 const html='<script type="application/ld+json">'+JSON.stringify({"@graph":[{"@type":["Recipe"],name:"Test &amp; recipe",recipeYield:"4 servings",totalTime:"PT1H15M",recipeIngredient:["100 g rice"],recipeInstructions:[{"@type":"HowToSection",itemListElement:[{"text":"Cook rice."}]}]}]})+'</script>';
 const parsed=fromJsonLD(html)!;assert.equal(parsed.title,"Test & recipe");assert.equal(parsed.minutes,75);assert.equal(parsed.servings,4);assert.deepEqual(parsed.steps,["Cook rice."]);assert.equal(fromJsonLD("<p>No recipe here</p>"),null);
});
test("sync rejects malformed records and out-of-range preferences",()=>{assert.equal(cellValueSchema("pref:budget").safeParse(-2).success,false);assert.equal(cellValueSchema("pref:unknown").safeParse("oops").success,false);assert.equal(cellValueSchema("recipe:x").safeParse({title:"incomplete"}).success,false);assert.equal(cellValueSchema("slot:2026-10-19:Dinner").safeParse({recipeId:"a",servings:0}).success,false);});
test("document recipe metadata survives validation and incomplete recipes stay out of automatic plans",()=>{
 const imported={...STARTER_RECIPES[0],id:"document-test",minutesUnknown:true,servingsUnknown:true,dietaryReviewNeeded:true,sourceGroup:"Breakfast / Grains",notes:["Keep this original note."],originalText:"Original recipe with its notes",ingredients:STARTER_RECIPES[0].ingredients.map(i=>({...i,price:0,original:`Original amount of ${i.name}`}))};
 const parsed=recipeSchema.parse(imported);assert.deepEqual(parsed.notes,imported.notes);assert.equal(parsed.originalText,imported.originalText);assert.equal(parsed.ingredients[0].original,imported.ingredients[0].original);
 const result=generatePlan([imported],{...DEFAULT_PREFS,meals:["Breakfast"]},dates,{},[]);assert.equal(Object.keys(result.changes).length,0);assert.equal(result.complete,false);
 const unpriced={...imported,minutesUnknown:false,servingsUnknown:false};assert.equal(Object.keys(generatePlan([unpriced],{...DEFAULT_PREFS,meals:["Breakfast"]},dates,{},[]).changes).length,0);
});
