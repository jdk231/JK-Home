import type { Ingredient, Recipe } from "./model";
const decode = (s: string) => s.replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/<[^>]+>/g,"").trim();
export function parseIngredient(line: string): Ingredient {
  const cleaned=decode(line).replace(/^[•*-]\s*/,"").replace(/(\d)([½¼¾])/g,"$1 $2").replace(/½/g,"0.5").replace(/¼/g,"0.25").replace(/¾/g,"0.75");
  const match=cleaned.match(/^((?:\d+\s+)?\d+\/\d+|\d+(?:\.\d+)?(?:\s+0\.(?:5|25|75))?)\s*(.*)$/);
  let quantity=1,name=cleaned,unit="each";
  if(match) { quantity=match[1].split(/\s+/).reduce((sum,part)=>{const fraction=part.split("/");return sum+(fraction.length===2?Number(fraction[0])/Number(fraction[1]):Number(part));},0);name=match[2]; }
  const u=name.match(/^(g|kg|ml|l|oz|lb|cups?|tbsp|tsp|tablespoons?|teaspoons?|slices?|cloves?|cans?|each)\b\.?\s*/i);
  if(u){unit=u[1].toLowerCase().replace(/^tablespoons?$/,"tbsp").replace(/^teaspoons?$/,"tsp").replace(/^cups$/,"cup").replace(/^slices$/,"slice").replace(/^cloves$/,"clove").replace(/^cans$/,"can");name=name.slice(u[0].length);}
  return {name:name.trim()||cleaned,quantity:quantity>0?quantity:1,unit,price:0,category:"Other"};
}
export function textToRecipe(text:string): Partial<Recipe> {
  const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean); const title=lines.shift()||"Imported recipe";
  const ingredientStart=lines.findIndex(l=>/^ingredients\s*:?$/i.test(l));
  const stepStart=lines.findIndex(l=>/^(instructions|method|directions|steps)\s*:?$/i.test(l));
  const ingredients=(ingredientStart>=0?lines.slice(ingredientStart+1,stepStart>=0?stepStart:undefined):stepStart>=0?lines.slice(0,stepStart):lines).filter(l=>!/^(serves|servings|yield)\s*:?\s*\d+/i.test(l)).map(parseIngredient);
  const steps=stepStart>=0?lines.slice(stepStart+1).map(s=>s.replace(/^\d+[.)]\s*/,"")):[];
  const yieldLine=lines.find(l=>/^(serves|servings|yield)\s*:?\s*\d+/i.test(l));
  const servings=yieldLine?Number(yieldLine.match(/\d+/)?.[0]):1;
  return {title,ingredients,steps,servings:Math.max(1,Math.min(100,servings)),servingsUnknown:!yieldLine};
}
export function fromJsonLD(html:string):Partial<Recipe>|null {
  const blocks=Array.from(html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
  const find=(node:any):any=>{
    if(!node||typeof node!=="object")return null;
    if(Array.isArray(node)){for(const n of node){const found=find(n);if(found)return found;}return null;}
    if([node["@type"]].flat().some(t=>t==="Recipe"))return node;
    for(const key of ["@graph","mainEntity","itemListElement","item"]){const found=find(node[key]);if(found)return found;}
    return null;
  };
  for(const block of blocks) {
    let r:any;try{r=find(JSON.parse(block[1]));}catch{continue;}if(!r)continue;
    const steps=(n:any):string[]=>typeof n==="string"?[decode(n)]:Array.isArray(n)?n.flatMap(steps):n?.itemListElement?steps(n.itemListElement):n?.text?[decode(n.text)]:[];
    const duration=String(r.totalTime||r.cookTime||"");const hours=duration.match(/(\d+)H/),minutes=duration.match(/(\d+)M/);
    const rawYield=Array.isArray(r.recipeYield)?r.recipeYield.find((v:unknown)=>/^\s*\d+(?:\s+servings?)?\s*$/i.test(String(v))):r.recipeYield;
    const yieldMatch=String(rawYield||"").match(/^\s*(\d+)(?:\s+servings?)?\s*$/i);
    return {title:decode(String(r.name||"Imported recipe")),description:decode(String(r.description||"")).slice(0,2000),servings:Math.max(1,Math.min(100,Number(yieldMatch?.[1])||1)),servingsUnknown:!yieldMatch,minutes:Math.max(1,Math.min(1440,Number(hours?.[1]||0)*60+Number(minutes?.[1]||0)||30)),ingredients:(Array.isArray(r.recipeIngredient)?r.recipeIngredient:[]).map((i:string)=>parseIngredient(String(i))),steps:steps(r.recipeInstructions)};
  }
  return null;
}
