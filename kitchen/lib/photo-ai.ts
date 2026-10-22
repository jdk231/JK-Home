import { newId } from "./id";
import type { PantryItem, Recipe } from "./model";
import { pantryPhoto, recipePhoto } from "./photo-contract";
export async function askPhotoAI(data: string, kind: "pantry" | "recipe") {
  const response = await fetch("/api/ai/photo", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({data, kind}), signal: AbortSignal.timeout(195_000)});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Ollama could not read this photo.");
  if (kind === "pantry") return pantryPhoto.parse(result.result).items.map(i => ({...i, id: newId(), category: "Other", expires: ""})) as PantryItem[];
  const recipe = recipePhoto.parse(result.result);
  return {...recipe, servings: recipe.servings ?? 1, minutes: recipe.minutes ?? 30, servingsUnknown: recipe.servings === null, minutesUnknown: recipe.minutes === null, dietaryReviewNeeded: true, ingredients: recipe.ingredients.map(i => ({...i, price: 0, category: "Other"}))} as Partial<Recipe>;
}
export async function imageData(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Choose a JPG, PNG or WebP image.");
  if (file.size > 10_000_000) throw new Error("Choose a photo smaller than 10 MB.");
  const bitmap = await createImageBitmap(file), factor = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas"); canvas.width = Math.round(bitmap.width * factor); canvas.height = Math.round(bitmap.height * factor);
  const context = canvas.getContext("2d"); if (!context) { bitmap.close(); throw new Error("This browser could not prepare the image."); }
  context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  return canvas.toDataURL("image/jpeg", .82).split(",")[1];
}
