import { describe, expect, it } from "vitest";
import source from "../../plugins/calories/core.js?raw";

// plugins/calories/core.js is a plain browser script: run it the way the page does
const scope: Record<string, unknown> = {};
new Function("window", "globalThis", source)(scope, scope);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Cal = scope.Cal as any;

describe("calories core (ported from Diaita)", () => {
  it("works out the goal from the body stats, with the safe minimum", () => {
    const r = Cal.wizardResult({
      male: false,
      age: 30,
      height: 165,
      weight: 60,
      work: "SEDENTARY",
      exercise: "NONE",
      plan: "LOSE_STEADY",
    });
    expect({ ...r }).toEqual({
      bmr: 1320,
      tdee: 1584,
      target: 1200,
      raisedToMinimum: true,
    });
    expect(
      Cal.wizardResult({
        male: true,
        age: 5,
        height: 180,
        weight: 80,
        work: "SEDENTARY",
        exercise: "NONE",
        plan: "MAINTAIN",
      }),
    ).toBeNull();
  });

  it("carries what is left of a finished day part into the next, never on a past day", () => {
    const eaten = { morning: 400, day: 0, evening: 0 };
    const shares = { morning: 30, day: 40 };
    const live = Cal.dayPartBudgets(
      2000,
      shares,
      eaten,
      13 * 60,
      Cal.DEFAULT_BOUNDS,
      true,
    );
    expect({ ...live.day }).toEqual({
      base: 800,
      target: 1000,
      carriedIn: 200,
    });
    const past = Cal.dayPartBudgets(
      2000,
      shares,
      eaten,
      13 * 60,
      Cal.DEFAULT_BOUNDS,
      false,
    );
    expect(past.day.target).toBe(800);
  });

  it("bands an overshoot by the slack and by whether the day is blown", () => {
    expect(Cal.dayPartBand(700, 600, 10, false)).toBe("medium");
    expect(Cal.dayPartBand(650, 600, 10, true)).toBe("small");
    expect(Cal.dayPartBand(700, 600, 10, true)).toBe("large");
    expect(Cal.calorieOverBand(2100, 2000, 2400)).toBe("goal");
    expect(Cal.calorieOverBand(2500, 2000, 2400)).toBe("maintenance");
    expect(Cal.calorieZone(2200, 2000, 2400)).toBe("between");
    expect(Cal.calorieZone(2600, 2500, 2000)).toBe("on");
  });

  it("scales a dish portion by eaten over cooked weight", () => {
    expect(Cal.dishFactor(3000, 300)).toBe(0.1);
    expect(Cal.dishFactor(null, 300)).toBeNull();
    expect(Cal.waterTarget(70, 30, 20)).toBe(1700);
  });

  it("reads foods from pasted JSON: per 100 g by default, a whole dish scaled by its grams", () => {
    const [a] = Cal.foodsFromJson('{"name":"Oats","kcal":370,"protein":13,"fat":7,"carbs":60}');
    expect({ ...a }).toEqual({ name: "Oats", kcal: 370, p: 13, f: 7, c: 60, fiber: 0, sugar: 0, salt: 0 });
    const list = Cal.foodsFromJson('[{"name":"Soup","grams":400,"kcal":200,"p":8,"f":4,"c":32,"salt":2}]');
    expect({ ...list[0] }).toEqual({ name: "Soup", kcal: 50, p: 2, f: 1, c: 8, fiber: 0, sugar: 0, salt: 0.5, serving: 400 });
    expect(() => Cal.foodsFromJson("{")).toThrow(/valid JSON/);
    expect(() => Cal.foodsFromJson('{"name":"X","kcal":1}')).toThrow(/protein/);
    expect(() => Cal.foodsFromJson("[]")).toThrow(/empty/);
  });

  it("collapses the entries of one logged dish into a row that knows its group", () => {
    const rows = Cal.groupRows([
      { name: "Oats", group: "g1", preset: "Porridge", kcal: 100 },
      { name: "Milk", group: "g1", preset: "Porridge", kcal: 50 },
      { name: "Apple", kcal: 40 },
    ]);
    expect(rows.map((r: { group?: string; name: string; items: unknown[] }) => [r.group, r.name, r.items.length])).toEqual([["g1", "Porridge", 2], [undefined, "Apple", 1]]);
  });

  it("reads a dish from pasted JSON: foods of your own by name, new foods in full, or the dish as one entry", () => {
    const rice = { key: "white_rice_dry", name: "White rice, dry", kcal: 365, p: 7.1, f: 0.7, c: 80 };
    const find = (n: string) => [rice].find((f) => f.key === n || f.name.toLowerCase() === n.toLowerCase());
    const d = Cal.dishFromJson(
      JSON.stringify({
        name: "Soup",
        meal: "Lunch",
        tags: ["soup", " soup ", "hot,"],
        cooked: 3000,
        items: [
          { name: "Chicken", grams: 500, kcal: 600, protein: 115, fat: 13, carbs: 0 },
          { food: "white rice, dry", grams: 100 },
          { name: "White rice, dry", grams: 100, kcal: 365, protein: 7.1, fat: 0.7, carbs: 80 },
        ],
      }),
      find,
    );
    expect(d.name).toBe("Soup");
    expect(d.meal).toBe("lunch");
    expect(d.cooked).toBe(3000);
    expect([...d.tags]).toEqual(["soup", "hot"]);
    expect(d.items[0].newFood).toMatchObject({ name: "Chicken", kcal: 120, p: 23, serving: 500 });
    expect(d.items[0].g).toBe(500);
    expect({ ...d.items[1] }).toEqual({ food: "white_rice_dry", g: 100 });
    // the same as a food already there points at it, no copy
    expect({ ...d.items[2] }).toEqual({ food: "white_rice_dry", g: 100 });
    // no items: the dish's own numbers make a dish of one entry
    const one = Cal.dishFromJson('{"name":"Borscht","grams":350,"kcal":210,"protein":9,"fat":8,"carbs":26}', find);
    expect(one.cooked).toBeNull();
    expect(one.items).toHaveLength(1);
    expect(one.items[0].g).toBe(350);
    expect(one.items[0].newFood.kcal).toBe(60);
    expect(() => Cal.dishFromJson('{"name":"X","items":[{"food":"nothing","grams":1}]}', find)).toThrow(/no food "nothing"/);
    expect(() => Cal.dishFromJson('{"name":"X","meal":"brunch","items":[]}', find)).toThrow(/meal/);
    expect(() => Cal.dishFromJson("[]", find)).toThrow(/one JSON object/);
    expect(() => Cal.dishFromJson('{"name":"X"}', find)).toThrow(/items/);
  });
});
