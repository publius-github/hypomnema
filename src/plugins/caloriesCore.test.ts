import { describe, expect, it } from "vitest";
import source from "../../plugins/calories/core.js?raw";
import presetsSource from "../../plugins/calories/presets.js?raw";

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

  it("reads a dish from pasted JSON: ready and given by its totals, or from items; nothing is added to the food base", () => {
    const rice = { key: "white_rice_dry", name: "White rice, dry", kcal: 365, p: 7.1, f: 0.7, c: 80 };
    const find = (n: string) => [rice].find((f) => f.key === n || f.name.toLowerCase() === n.toLowerCase());
    // a ready dish: the totals for its grams, logged by the grams eaten; its weight is those grams
    const one = Cal.dishFromJson('{"name":"Goulash","meal":"Dinner","tags":["a"," a ","b,"],"grams":400,"kcal":520,"protein":38,"fat":28,"carbs":30}', find);
    expect(one.meal).toBe("dinner");
    expect([...one.tags]).toEqual(["a", "b"]);
    expect(one.cooked).toBe(400);
    expect(one.items).toHaveLength(1);
    expect(one.items[0].g).toBe(400);
    expect(one.items[0].inline).toMatchObject({ name: "Goulash", kcal: 130, p: 9.5, f: 7, c: 7.5 });
    expect(one.items[0].inline.serving).toBeUndefined();
    // from items: foods of your own by name, new ones in full (kept inside the dish); the dish weighs their sum
    const d = Cal.dishFromJson(
      JSON.stringify({
        name: "Soup",
        items: [
          { name: "Chicken", grams: 500, kcal: 600, protein: 115, fat: 13, carbs: 0 },
          { food: "white rice, dry", grams: 100 },
          { name: "White rice, dry", grams: 100, kcal: 365, protein: 7.1, fat: 0.7, carbs: 80 },
        ],
      }),
      find,
    );
    expect(d.cooked).toBe(700);
    expect(d.items[0].inline).toMatchObject({ name: "Chicken", kcal: 120, p: 23 });
    expect({ ...d.items[1] }).toEqual({ food: "white_rice_dry", g: 100 });
    // the same as a food already there points at it, no copy
    expect({ ...d.items[2] }).toEqual({ food: "white_rice_dry", g: 100 });
    // cooked says what the finished whole weighs
    expect(Cal.dishFromJson('{"name":"X","cooked":2500,"items":[{"food":"white_rice_dry","grams":100}]}', find).cooked).toBe(2500);
    expect(() => Cal.dishFromJson('{"name":"X","items":[{"food":"nothing","grams":1}]}', find)).toThrow(/no food "nothing"/);
    expect(() => Cal.dishFromJson('{"name":"X","meal":"brunch","kcal":1,"protein":1,"fat":1,"carbs":1}', find)).toThrow(/meal/);
    expect(() => Cal.dishFromJson("[]", find)).toThrow(/one JSON object/);
    // portions: optional, above 0; // notes are allowed, a // inside a string is not one
    const withPortions = Cal.dishFromJson('// note\n{"name":"A // B", // required\n"portions":4,"kcal":1,"protein":1,"fat":1,"carbs":1}', find);
    expect(withPortions.name).toBe("A // B");
    expect(withPortions.portions).toBe(4);
    expect(Cal.dishFromJson('{"name":"X","kcal":1,"protein":1,"fat":1,"carbs":1}', find).portions).toBeNull();
    expect(() => Cal.dishFromJson('{"name":"X","portions":0,"kcal":1,"protein":1,"fat":1,"carbs":1}', find)).toThrow(/portions/);
    expect(Cal.portionGrams(1600, 4)).toBe(400);
    expect(Cal.portionGrams(1600, null)).toBeNull();
    expect(() => Cal.dishFromJson('{"name":"X"}', find)).toThrow(/kcal/);
  });

  it("the JSON templates in the editors are valid as they stand", () => {
    const template = (name: string) =>
      new RegExp(`const ${name} = \`([\\s\\S]*?)\`;`).exec(presetsSource)![1];
    expect(Cal.foodsFromJson(template("SAMPLE"))[0].name).toBe("Borscht, a bowl");
    const find = (n: string) =>
      n.toLowerCase().startsWith("white") ? { key: "rice", kcal: 1, p: 1, f: 1, c: 1 } : undefined;
    expect(Cal.dishFromJson(template("DISH_READY"), find).portions).toBe(4);
    expect(Cal.dishFromJson(template("DISH_ITEMS"), find).items).toHaveLength(3);
  });
});
