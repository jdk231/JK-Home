import { z } from "zod";
export const photoItem = z.object({name: z.string().trim().min(1).max(160), quantity: z.number().positive().max(100000), unit: z.string().max(40)});
export const pantryPhoto = z.object({items: z.array(photoItem).max(50)});
export const recipePhoto = z.object({
  title: z.string().trim().min(1).max(180), description: z.string().max(2000).optional(),
  servings: z.number().int().min(1).max(100).nullable(), minutes: z.number().int().min(1).max(1440).nullable(),
  ingredients: z.array(photoItem).min(1).max(100), steps: z.array(z.string().min(1).max(2000)).min(1).max(100),
});
const jsonItem = {type: "object", properties: {name: {type: "string"}, quantity: {type: "number"}, unit: {type: "string"}}, required: ["name", "quantity", "unit"], additionalProperties: false};
export const outputFormats = {
  pantry: {type: "object", properties: {items: {type: "array", items: jsonItem}}, required: ["items"], additionalProperties: false},
  recipe: {type: "object", properties: {title: {type: "string"}, description: {type: "string"}, servings: {type: ["integer", "null"]}, minutes: {type: ["integer", "null"]}, ingredients: {type: "array", items: jsonItem}, steps: {type: "array", items: {type: "string"}}}, required: ["title", "description", "servings", "minutes", "ingredients", "steps"], additionalProperties: false},
};
