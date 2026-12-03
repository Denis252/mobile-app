import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const scriptBlocks = [...html.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script\\s*>/gi)];
assert.equal(scriptBlocks.length, 1, "index.html должен содержать один встроенный script");
const script = scriptBlocks[0][1];
new vm.Script(script, { filename: "index.html:inline-script" });
console.log("PASS: встроенный JavaScript синтаксически корректен");

function extractBetween(source, startToken, endToken) {
  const start = source.indexOf(startToken);
  assert.notEqual(start, -1, `Не найден участок: ${startToken}`);
  const end = source.indexOf(endToken, start);
  assert.notEqual(end, -1, `Не найден конец участка: ${endToken}`);
  return source.slice(start, end).trim();
}

const latestWeight = weights => weights?.length ? weights[weights.length - 1].kg : 70;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const calcSource = extractBetween(script, "function calcTargets(p){", "\\nfunction targets(){");
const calcTargets = vm.runInNewContext(`(${calcSource})`, { latestWeight, clamp });

const maintenance = calcTargets({
  sex: "f", age: 35, height: 165, startWeight: 70, goalWeight: 70,
  activity: 1.375, pace: "mid", protPerKg: 1.6, fatPct: 30,
  fiber: 28, water: 2000, _w: [{ kg: 70 }]
});
assert.equal(maintenance.isWeightLossGoal, false);
assert.equal(maintenance.kcal, maintenance.tdee - (maintenance.tdee % 10));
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
assert.ok(macroCalories <= constrained.kcal, `Калории БЖУ (${macroCalories}) превышают план (${constrained.kcal})`);
assert.equal(constrained.proteinAdjusted, true);
console.log("PASS: сумма калорий из БЖУ не превышает низкий калорийный план");

// Ensure the separate menu switches behave independently.
const prefsLine = script.split("\\n").find(line => line.startsWith("function okPrefs(f,p){"));
assert.ok(prefsLine, "Не найдена функция фильтров меню");
const okPrefs = vm.runInNewContext(`(${prefsLine})`);
assert.equal(okPrefs({ tags: ["fish"] }, { veg: true, noFish: false, noDairy: false }), true);
assert.equal(okPrefs({ tags: ["fish"] }, { veg: true, noFish: true, noDairy: false }), false);
assert.equal(okPrefs({ tags: ["meat"] }, { veg: true, noFish: false, noDairy: false }), false);
console.log("PASS: фильтры без мяса и без рыбы не конфликтуют");

// Check that unknown fibre is not silently treated as zero in the 7-day insights.
assert.match(script, /unknownFiberEntries=logged\\.reduce/);
assert.match(script, /if\\(!unknownFiberEntries\\)/);
assert.match(script, /не приравнивать неизвестные значения к нулю/);
console.log("PASS: неполные данные клетчатки не классифицируются как нулевое потребление");

// Check the contrast calculation and ensure the slider's kcal output is announced.
const contrastMatch = script.match(/const contrastRatio=\\(a,b\\)=>\\(Math\\.max\\(a,b\\)\\+\\.05\\)\\/\\(Math\\.min\\(a,b\\)\\+\\.05\\);/);
assert.ok(contrastMatch, "Не найден WCAG contrast ratio helper");
const ratioExpression = contrastMatch[0].replace("const contrastRatio=", "").replace(/;$/, "");
const contrastRatio = vm.runInNewContext(`(${ratioExpression})`);
assert.ok(contrastRatio(0.9, 0.006) > contrastRatio(0.9, 1));
assert.match(html, /id="dKcalValue" aria-live="polite" aria-atomic="true"/);
console.log("PASS: контраст выбирается по относительной яркости, kcal live region доступен");

console.log("Все проверки index.html завершены успешно.");
