import { apiRequest } from "./api";

export type AppGoal = { id: string; title: string; category: string; unit: string; current: number; target: number; done: boolean };
export type AppTask = { id: string; title: string; done: boolean; goalId?: string };
export type ShoppingItem = { id: string; name: string; amount: number; unit: string; checked: boolean; emoji?: string };
export type AppReminder = { id: string; label: string; time: string; enabled: boolean };
export type CustomFood = { id: string; name: string; kcal: number; protein: number; fat: number; carbs: number; fiber: number | null };
export type CustomHabit = { id: string; label: string; emoji: string };
export type AppData = {
  goals: AppGoal[]; tasks: AppTask[]; shoppingList: ShoppingItem[]; reminders: AppReminder[];
  favorites: string[]; customFoods: CustomFood[]; customHabits: CustomHabit[];
  settings: { theme: "forest" | "light" | "dark"; accent: "green" | "blue" | "amber"; waterGoalMl: number | null };
  tipOffset: number;
};
export const emptyAppData = (): AppData => ({
  goals: [], tasks: [], shoppingList: [], reminders: [], favorites: [], customFoods: [], customHabits: [],
  settings: { theme: "forest", accent: "green", waterGoalMl: null }, tipOffset: 0,
});
export function normalizeAppData(value: unknown): AppData {
  const fallback = emptyAppData();
  if (!value || typeof value !== "object" || Array.isArray(value)) return fallback;
  const raw = value as Partial<AppData>;
  return {
    ...fallback,
    ...raw,
    goals: Array.isArray(raw.goals) ? raw.goals : fallback.goals,
    tasks: Array.isArray(raw.tasks) ? raw.tasks : fallback.tasks,
    shoppingList: Array.isArray(raw.shoppingList) ? raw.shoppingList : fallback.shoppingList,
    reminders: Array.isArray(raw.reminders) ? raw.reminders : fallback.reminders,
    favorites: Array.isArray(raw.favorites) ? raw.favorites : fallback.favorites,
    customFoods: Array.isArray(raw.customFoods) ? raw.customFoods.map(food => ({ ...food, fiber: typeof food.fiber === "number" && Number.isFinite(food.fiber) ? food.fiber : null })) : fallback.customFoods,
    customHabits: Array.isArray(raw.customHabits) ? raw.customHabits : fallback.customHabits,
    settings: { ...fallback.settings, ...(raw.settings ?? {}) },
    tipOffset: typeof raw.tipOffset === "number" && Number.isFinite(raw.tipOffset) ? raw.tipOffset : fallback.tipOffset,
  };
}

export async function getAppData(token: string) {
  return apiRequest<{ data: AppData | null; updatedAt: string | null }>("/app-data", { headers: { Authorization: `Bearer ${token}` } });
}
export async function saveAppData(token: string, data: AppData) {
  return apiRequest<{ data: AppData; updatedAt: string }>("/app-data", {
    method: "PUT", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(data),
  });
}
