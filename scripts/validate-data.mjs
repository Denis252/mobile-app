import { readFileSync } from "node:fs";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const foodRows = readJson("../src/data/foodCatalog.json");
const recipeFoods = readJson("../src/data/budgetFoodBase.json");
const recipeSeeds = readJson("../src/data/budgetRecipeSeeds.json");

const fail = (message) => {
  console.error(`DATA CHECK FAILED: ${message}`);
  process.exitCode = 1;
};
const finiteNonNegative = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;

if (!Array.isArray(foodRows) || foodRows.length < 1000) fail("Food catalogue is missing or unexpectedly small.");
else {
  const ids = new Set();
  for (const [index, row] of foodRows.entries()) {
    if (!Array.isArray(row) || row.length !== 15) { fail(`Food row ${index} must contain 15 fields.`); continue; }
    if (typeof row[0] !== "string" || !row[0] || typeof row[1] !== "string" || !row[1]) fail(`Food row ${index} has no id or name.`);
    if (ids.has(row[0])) fail(`Duplicate food id: ${row[0]}.`);
    ids.add(row[0]);
    for (const field of [3, 4, 5, 6]) if (!finiteNonNegative(row[field])) fail(`Invalid nutrition number in food row ${index}, field ${field}.`);
    if (row[7] !== null && !finiteNonNegative(row[7])) fail(`Invalid fibre value in food row ${index}.`);
    if (row[8] !== null && (!finiteNonNegative(row[8]) || row[8] === 0)) fail(`Invalid portion size in food row ${index}.`);
    if (typeof row[14] !== "string") fail(`Missing search aliases in food row ${index}.`);
  }

  const normalize = (value) => value.toLocaleLowerCase("ru-RU").replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/gi, " ").trim();
  const search = (query) => {
    const terms = normalize(query).split(/\s+/).filter(Boolean);
    return foodRows.map((row) => {
      const name = normalize(row[1]), brand = normalize(row[2] || ""), aliases = normalize(row[14] || "");
      let score = 0;
      for (const term of terms) {
        if (name === term) score += 7;
        else if (name.startsWith(term)) score += 5;
        else if (name.includes(term)) score += 4;
        else if (brand.includes(term)) score += 2;
        else if (aliases.includes(term)) score += 1.5;
        else return null;
      }
      return { name: row[1], score };
    }).filter(Boolean).sort((a,b) => b.score-a.score || a.name.localeCompare(b.name,"ru"));
  };
  for (const term of ["Борщ", "Яблоко", "рис", "курица"]) {
    if (search(term).length === 0) fail(`Food search returned no results for "${term}".`);
  }
}

if (!recipeFoods || typeof recipeFoods !== "object" || !Array.isArray(recipeSeeds)) fail("Recipe source data is missing.");
else {
  let recipeCount = 0;
  for (const [seedIndex, seed] of recipeSeeds.entries()) {
    if (!seed.name || !Array.isArray(seed.base) || !Array.isArray(seed.variants) || !Array.isArray(seed.steps) || seed.steps.length === 0) {
      fail(`Recipe seed ${seedIndex} is incomplete.`);
      continue;
    }
    for (const [variantIndex, [variantName, extras]] of seed.variants.entries()) {
      recipeCount += 1;
      if (typeof variantName !== "string" || !Array.isArray(extras)) fail(`Invalid variant ${seedIndex}-${variantIndex}.`);
      const amounts = new Map();
      for (const [foodId, grams] of [...seed.base, ...extras]) {
        if (!recipeFoods[foodId]) fail(`Missing recipe food reference "${foodId}" in "${seed.name}".`);
        if (!finiteNonNegative(grams) || grams === 0) fail(`Invalid ingredient amount in "${seed.name}".`);
        amounts.set(foodId, (amounts.get(foodId) || 0) + grams);
      }
      let gramsTotal = 0, kcal = 0, protein = 0, fat = 0, carbs = 0;
      for (const [foodId, grams] of amounts) {
        const food = recipeFoods[foodId];
        if (!food) continue;
        gramsTotal += grams;
        kcal += food.kcal * grams / 100;
        protein += food.protein * grams / 100;
        fat += food.fat * grams / 100;
        carbs += food.carbs * grams / 100;
      }
      if (!finiteNonNegative(gramsTotal) || gramsTotal <= 0 || !finiteNonNegative(kcal) || kcal <= 0) fail(`Invalid totals for recipe "${seed.name} — ${variantName}".`);
      if ([protein, fat, carbs].some((value) => !finiteNonNegative(value))) fail(`Invalid macro totals for recipe "${seed.name}".`);
    }
  }
  if (recipeCount !== 200) fail(`Expected 200 recipe variants, found ${recipeCount}.`);
}

if (!process.exitCode) console.log(`Content checks passed: ${foodRows.length} foods and 200 recipe variants; search and recipe references are valid.`);
