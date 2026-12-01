import assert from "node:assert/strict";
import { test } from "node:test";
import { parseStepTimers, formatTimer, formatDurationLabel, remainingSeconds } from "../lib/cook-timer";
import { planWeekOptions, weekOffsetLabel, startOfWeek, addDays, type Cells, type Recipe } from "../lib/model";
import { mealEvents } from "../lib/calendar-meals";
import { STARTER_RECIPES } from "../lib/recipes";

test("parseStepTimers detects single, range, compound, fractional, and multi-step durations", () => {
  assert.deepEqual(parseStepTimers("Bake for 25 minutes until golden."), [
    { seconds: 1500, label: "25 min" },
  ]);

  assert.deepEqual(parseStepTimers("Sear steaks for 4–6 minutes per side, then rest 5 mins."), [
    { seconds: 240, label: "4 min", rangeLabel: "4–6 min" },
    { seconds: 300, label: "5 min" },
  ]);

  assert.deepEqual(parseStepTimers("Simmer 20 to 25 min until thickened."), [
    { seconds: 1200, label: "20 min", rangeLabel: "20–25 min" },
  ]);

  assert.deepEqual(parseStepTimers("Roast for 1 hour 30 minutes, basting halfway."), [
    { seconds: 5400, label: "1 hr 30 min" },
  ]);

  assert.deepEqual(parseStepTimers("Braise 1h 15m or chill ½ hour before slicing."), [
    { seconds: 4500, label: "1 hr 15 min" },
    { seconds: 1800, label: "30 min" },
  ]);

  assert.deepEqual(parseStepTimers("Slow cook for 1 1/2 hours and toast 45 seconds."), [
    { seconds: 5400, label: "1 hr 30 min" },
    { seconds: 45, label: "45 sec" },
  ]);

  assert.deepEqual(
    parseStepTimers("Preheat oven to 400°F. Toss 2 cups broccoli with 1 tbsp olive oil in a 10-inch pan."),
    [],
  );
});

test("formatTimer, formatDurationLabel, and remainingSeconds compute accurate countdowns", () => {
  assert.equal(formatTimer(0), "0:00");
  assert.equal(formatTimer(9), "0:09");
  assert.equal(formatTimer(125), "2:05");
  assert.equal(formatTimer(3665), "1:01:05");
  assert.equal(formatDurationLabel(90), "1 min 30 sec");
  assert.equal(formatDurationLabel(5400), "1 hr 30 min");

  assert.equal(remainingSeconds({ remainingSec: 42, running: false, endsAt: null }, 10_000), 42);
  assert.equal(remainingSeconds({ remainingSec: 60, running: true, endsAt: 15_200 }, 10_000), 6);
  assert.equal(remainingSeconds({ remainingSec: 60, running: true, endsAt: 9_000 }, 10_000), 0);
});

test("planWeekOptions generates multi-week choices and weekOffsetLabel describes spans cleanly", () => {
  const current = startOfWeek(new Date("2026-10-21T12:00:00"), 1); // Mon 2026-10-19
  const weeks = planWeekOptions(current, current, 4, undefined, 1);
  assert.equal(weeks.length, 4);
  assert.deepEqual(
    weeks.map((w) => [w.weekStart, w.offset, w.dates.length]),
    [
      ["2026-10-19", 0, 7],
      ["2026-10-26", 1, 7],
      ["2026-11-02", 2, 7],
      ["2026-11-09", 3, 7],
    ],
  );

  // Including a day outside the 4-week window adds its week in sorted order without duplicates.
  const withFarDay = planWeekOptions(current, current, 4, "2026-12-03", 1);
  assert.equal(withFarDay.length, 5);
  assert.equal(withFarDay[4].weekStart, "2026-11-30");
  assert.equal(withFarDay[4].offset, 6);
  assert.ok(withFarDay[4].dates.includes("2026-12-03"));

  // Sunday week start
  const sundayCurrent = startOfWeek(new Date("2026-10-21T12:00:00"), 0); // Sun 2026-10-18
  const sundayWeeks = planWeekOptions(addDays(sundayCurrent, 7), sundayCurrent, 2, undefined, 0);
  assert.equal(sundayWeeks[0].weekStart, "2026-10-25");
  assert.equal(sundayWeeks[0].offset, 1);
  assert.equal(sundayWeeks[1].weekStart, "2026-11-01");
  assert.equal(sundayWeeks[1].offset, 2);

  assert.equal(weekOffsetLabel(0), "This week");
  assert.equal(weekOffsetLabel(1), "Next week");
  assert.equal(weekOffsetLabel(-1), "Last week");
  assert.equal(weekOffsetLabel(2), "In 2 weeks");
  assert.equal(weekOffsetLabel(0, 2), "This & next week");
  assert.equal(weekOffsetLabel(1, 2), "Next 2 weeks");
});

test("mealEvents exposes slotKey and mealTarget so calendar removal preserves the recipe", () => {
  const customRecipe: Recipe = {
    ...STARTER_RECIPES[0],
    id: "custom-chili",
    title: "Weeknight Chili",
    custom: true,
  };
  const stamp = Date.now();
  const cells: Cells = {
    "recipe:custom-chili": { value: customRecipe, stamp, actor: "test" },
    "slot:2026-10-20:Dinner": { value: { recipeId: "custom-chili", servings: 4, cooked: true }, stamp, actor: "test" },
    "slot:2026-10-20:Dinner:side:s1": { value: { recipeId: STARTER_RECIPES[1].id, servings: 2 }, stamp, actor: "test" },
  };

  const events = mealEvents(cells);
  assert.equal(events.length, 2);
  const main = events.find((e) => !e.isSide)!;
  const side = events.find((e) => e.isSide)!;

  assert.equal(main.slotKey, "slot:2026-10-20:Dinner");
  assert.deepEqual(main.mealTarget, { day: "2026-10-20", meal: "Dinner" });
  assert.equal(main.recipeTitle, "Weeknight Chili");
  assert.equal(main.servings, 4);
  assert.equal(main.cooked, true);

  assert.equal(side.slotKey, "slot:2026-10-20:Dinner:side:s1");
  assert.deepEqual(side.mealTarget, { day: "2026-10-20", meal: "Dinner", sideId: "s1" });

  // Removing only the meal slot from the calendar keeps the recipe and other meals intact.
  const afterRemoval: Cells = {
    ...cells,
    [main.slotKey]: { value: null, stamp: stamp + 1, actor: "test" },
  };
  const remainingEvents = mealEvents(afterRemoval);
  assert.equal(remainingEvents.length, 1);
  assert.equal(remainingEvents[0].slotKey, side.slotKey);
  assert.ok(afterRemoval["recipe:custom-chili"]?.value);
});
