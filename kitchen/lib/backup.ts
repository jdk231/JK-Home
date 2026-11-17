import { z } from "zod";
import { cellValueSchema } from "./validation";
import type { Cells } from "./model";

export function backupValues(input: unknown): Record<string, unknown> {
  const data = z.object({
    app: z.enum(["J&K Home", "Home Planner", "Meal Plan App", "NeatEat Personal"]), // Read existing exports.
    version: z.literal(1),
    cells: z.record(z.string().min(1).max(240).regex(/^(pref|recipe|pantry|slot|checked|grocery|shopping|price|expense):/), z.object({value: z.unknown(), stamp: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), actor: z.string().min(1).max(100)})),
  }).parse(input);
  if (Object.keys(data.cells).length > 20_000) throw new Error("The backup contains too many records.");
  return Object.fromEntries(Object.entries(data.cells as Cells).map(([key, cell]) => [key, cellValueSchema(key).parse(cell.value)]));
}
