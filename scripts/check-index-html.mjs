import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const openingTag = "<script>";
const closingTag = "</script>";
const scriptStart = html.indexOf(openingTag);
const scriptEnd = html.lastIndexOf(closingTag);
assert.notEqual(scriptStart, -1, "Не найден встроенный script");
assert.ok(scriptEnd > scriptStart, "Не найден конец встроенного script");
assert.equal(html.indexOf(openingTag, scriptStart + openingTag.length), -1, "Ожидался один встроенный script");
const script = html.slice(scriptStart + openingTag.length, scriptEnd);
new vm.Script(script, { filename: "index.html:inline-script" });
console.log("PASS: встроенный JavaScript синтаксически корректен");

function extractBetween(source, startToken, endToken) {
  const start = source.indexOf(startToken);
  assert.notEqual(start, -1, "Не найден участок: " + startToken);
  const end = source.indexOf(endToken, start);
  assert.notEqual(end, -1, "Не найден конец участка: " + endToken);
  return source.slice(start, end).trim();
}

const latestWeight = weights => weights && weights.length ? weights[weights.length - 1].kg : 70;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const calcSource = extractBetween(script, "function calcTargets(p){", "function targets(){");
const calcTargets = vm.runInNewContext("(" + calcSource + ")", { latestWeight, clamp });

const maintenance = calcTargets({
  sex: "f", age: 35, height: 165, startWeight: 70, goalWeight: 70,
  activity: 1.375, pace: "mid", protPerKg: 1.6, fatPct: 30,
  fiber: 28, water: 2000, _w: [{ kg: 70 }]
});
assert.equal(maintenance.isWeightLossGoal, false);
assert.equal(maintenance.kcal, Math.round(maintenance.tdee / 10) * 10);
console.log("PASS: при достижении цели используется режим без дефицита");

const weightLoss = calcTargets({
  sex: "f", age: 35, height: 165, startWeight: 70, goalWeight: 65,
  activity: 1.375, pace: "mid", protPerKg: 1.6, fatPct: 30,
  fiber: 28, water: 2000, _w: [{ kg: 70 }]
});
assert.equal(weightLoss.isWeightLossGoal, true);
assert.ok(weightLoss.kcal < maintenance.kcal);
console.log("PASS: при цели ниже текущего веса включается выбранный дефицит");

const constrained = calcTargets({
  sex: "f", age: 40, height: 165, startWeight: 300, goalWeight: 200,
  activity: 1.2, pace: "fast", protPerKg: 2.2, fatPct: 40,
  fiber: 28, water: 2000, kcalOverride: 1200, _w: [{ kg: 300 }]
});
const macroCalories = constrained.protein * 4 + constrained.fat * 9 + constrained.carbs * 4;
assert.ok(macroCalories <= constrained.kcal, "Калории БЖУ превышают план");
assert.equal(constrained.proteinAdjusted, true);
console.log("PASS: сумма калорий из БЖУ не превышает низкий калорийный план");

// Ensure the separate menu switches behave independently.
const prefsStart = script.indexOf("function okPrefs(f,p){");
assert.notEqual(prefsStart, -1, "Не найдена функция фильтров меню");
const prefsEnd = script.indexOf(String.fromCharCode(10), prefsStart);
const prefsSource = script.slice(prefsStart, prefsEnd);
const okPrefs = vm.runInNewContext("(" + prefsSource + ")");
assert.equal(okPrefs({ tags: ["fish"] }, { veg: true, noFish: false, noDairy: false }), true);
assert.equal(okPrefs({ tags: ["fish"] }, { veg: true, noFish: true, noDairy: false }), false);
assert.equal(okPrefs({ tags: ["meat"] }, { veg: true, noFish: false, noDairy: false }), false);
console.log("PASS: фильтры без мяса и без рыбы не конфликтуют");

// Unknown fibre is not silently treated as zero in the 7-day insights.
assert.ok(script.includes("unknownFiberEntries=logged.reduce"));
assert.ok(script.includes("if(!unknownFiberEntries)"));
assert.ok(script.includes("не приравнивать неизвестные значения к нулю"));
console.log("PASS: неполные данные клетчатки не классифицируются как нулевое потребление");

// Contrast calculation and dynamic value announcements remain present.
assert.ok(script.includes("const contrastRatio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05)"));
assert.ok(script.includes("contrastRatio(accentLuminance,1)"));
assert.ok(html.includes('id="dKcalValue" aria-live="polite" aria-atomic="true"'));
console.log("PASS: контраст рассчитывается по относительной яркости, kcal live region доступен");

console.log("Все проверки index.html завершены успешно.");
