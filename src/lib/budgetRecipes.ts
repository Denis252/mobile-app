import seeds from "../data/budgetRecipeSeeds.json";
import foods from "../data/budgetFoodBase.json";

type Ingredient = [string, number];
type Seed = { name: string; emoji: string; category: string; meal: string; minutes: number; cost: number; base: Ingredient[]; variants: [string, Ingredient[]][]; steps: string[] };
type IngredientInfo = { name: string; emoji: string; category: string; kcal: number; protein: number; fat: number; carbs: number; fiber: number };
const foodMap = foods as unknown as Record<string, IngredientInfo>;

export type BudgetRecipe = {
  id: string; name: string; emoji: string; category: string; meal: string; minutes: number;
  costLevel: number; ingredients: { id: string; name: string; amount: number; unit: string; emoji: string }[];
  addedWaterGrams: number;
  kcal: number; protein: number; fat: number; carbs: number; fiber: number; steps: string[];
};

export const BUDGET_RECIPES: BudgetRecipe[] = (seeds as unknown as Seed[]).flatMap((seed, si) =>
  seed.variants.map(([variantName, extra], vi) => {
    const amounts = new Map<string, number>();
    [...seed.base, ...extra].forEach(([id, amount]) => amounts.set(id, (amounts.get(id) || 0) + amount));
    const ingredients = [...amounts.entries()].map(([id, amount]) => {
      const info = foodMap[id];
      return { id, name: info?.name || id, amount, unit: "г", emoji: info?.emoji || "🥣" };
    });
    const totals = ingredients.reduce((a, ingredient) => {
      const info = foodMap[ingredient.id];
      if (!info) return a;
      const ratio = ingredient.amount / 100;
      return { kcal: a.kcal + info.kcal * ratio, protein: a.protein + info.protein * ratio, fat: a.fat + info.fat * ratio, carbs: a.carbs + info.carbs * ratio, fiber: a.fiber + info.fiber * ratio };
    }, { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 });
    return {
      id: `budget-${si+1}-${vi+1}`, name: variantName ? `${seed.name} — ${variantName}` : seed.name,
      emoji: seed.emoji, category: seed.category, meal: seed.meal, minutes: seed.minutes,
      costLevel: seed.cost,
      ingredients,
      addedWaterGrams: (() => {
        const match = seed.steps.join(" ").match(/(\d+(?:[.,]\d+)?)\s*мл\s+воды/i);
        return match ? Number(match[1].replace(",", ".")) : 0;
      })(),
      ...totals, steps: seed.steps,
    };
  }),
);
