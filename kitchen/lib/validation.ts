import { z } from "zod";
const safeText = z.string().max(2000);
export const ingredientSchema = z.object({ name: z.string().trim().min(1).max(160), quantity: z.number().positive().max(100000), unit: z.string().max(40), price: z.number().min(0).max(10000), category: z.string().max(80), original:safeText.optional(), group:z.string().max(120).optional(), quantityUnknown:z.boolean().optional() });
export const recipeSchema = z.object({ id: z.string().min(1).max(100), title: z.string().trim().min(1).max(180), description: safeText, meal: z.enum(["Breakfast","Lunch","Dinner","Snack"]), diets: z.array(z.string().max(40)).max(15), allergens: z.array(z.string().max(40)).max(20), minutes: z.number().int().min(1).max(1440), servings: z.number().int().min(1).max(100), ingredients: z.array(ingredientSchema).min(1).max(100), steps: z.array(safeText).min(1).max(100), emoji: z.string().max(20), color: z.string().regex(/^#[a-fA-F0-9]{6}$/), favorite: z.boolean().optional(), source: z.string().max(2000).optional(), custom: z.boolean().optional(), sourceGroup:z.string().max(180).optional(), minutesUnknown:z.boolean().optional(), servingsUnknown:z.boolean().optional(), dietaryReviewNeeded:z.boolean().optional(), notes:z.array(safeText).max(100).optional(), originalText:z.string().max(50000).optional(), referenceImages:z.array(z.object({src:z.string().max(400000).regex(/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/),caption:z.string().max(200)})).max(5).optional() });
export function cellValueSchema(key: string): z.ZodTypeAny {
  if (key.startsWith("recipe:")) return recipeSchema.nullable();
  if (key.startsWith("slot:")) return z.object({ recipeId: z.string().max(100), servings: z.number().int().min(1).max(100), cooked: z.boolean().optional() }).nullable();
  if (key.startsWith("pantry:")) return z.object({ id: z.string().max(100), name: z.string().trim().min(1).max(160), quantity: z.number().positive().max(100000), unit: z.string().max(40), category: z.string().max(80), expires: z.string().max(20) }).nullable();
  if (key.startsWith("grocery:")) return ingredientSchema.extend({ id: z.string().max(100) }).nullable();
  if (key.startsWith("expense:")) return z.object({ id: z.string().max(100), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), store: z.string().max(160), amount: z.number().min(0).max(1000000), note: z.string().max(1000) }).nullable();
  if (key.startsWith("price:")) return z.number().min(0).max(10000).nullable();
  if (key.startsWith("checked:")) return z.boolean().nullable();
  const pref = key.slice(5);
  const schemas: Record<string,z.ZodTypeAny> = { budget: z.number().min(1).max(1000000), servings: z.number().int().min(1).max(20), currency: z.enum(["USD","GBP","EUR","CAD","AUD","NZD","INR"]), store: z.string().max(160), diet: z.string().max(40), allergies: z.array(z.string().max(40)).max(20), excluded: z.string().max(1000), maxMinutes: z.number().int().min(5).max(1440), meals: z.array(z.enum(["Breakfast","Lunch","Dinner","Snack"])).min(1).max(4), usePantry: z.boolean(), weekStart: z.number().int().min(0).max(1) };
  return schemas[pref] || z.never();
}
