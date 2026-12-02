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
  const raw = value as Record<string, unknown>;
  const record = (item: unknown): item is Record<string, unknown> => !!item && typeof item === "object" && !Array.isArray(item);
  const text = (item: unknown, max: number) => typeof item === "string" && item.trim().length > 0 && item.length <= max;
  const finite = (item: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) => typeof item === "number" && Number.isFinite(item) && item >= min && item <= max;
  const goals = Array.isArray(raw.goals) ? raw.goals.filter((item): item is AppGoal =>
    record(item) && text(item.id, 80) && text(item.title, 100) && typeof item.category === "string" && item.category.length <= 40 &&
    typeof item.unit === "string" && item.unit.length <= 20 && finite(item.current, 0, 1_000_000) && finite(item.target, 0.01, 1_000_000) &&
    typeof item.done === "boolean") : [];
  const tasks = Array.isArray(raw.tasks) ? raw.tasks.filter((item): item is AppTask =>
    record(item) && text(item.id, 80) && text(item.title, 120) && typeof item.done === "boolean" &&
    (item.goalId === undefined || (typeof item.goalId === "string" && item.goalId.length <= 80))) : [];
  const shoppingList = Array.isArray(raw.shoppingList) ? raw.shoppingList.filter((item): item is ShoppingItem =>
    record(item) && text(item.id, 80) && text(item.name, 120) && finite(item.amount, 0, 100_000) &&
    typeof item.unit === "string" && item.unit.length <= 20 && typeof item.checked === "boolean" &&
    (item.emoji === undefined || (typeof item.emoji === "string" && item.emoji.length <= 12))) : [];
  const reminders = Array.isArray(raw.reminders) ? raw.reminders.filter((item): item is AppReminder =>
    record(item) && text(item.id, 80) && text(item.label, 80) && typeof item.time === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time) && typeof item.enabled === "boolean") : [];
  const customFoods = Array.isArray(raw.customFoods) ? raw.customFoods.filter((item): item is CustomFood =>
    record(item) && text(item.id, 80) && text(item.name, 120) && finite(item.kcal, 0, 1000) &&
    finite(item.protein, 0, 500) && finite(item.fat, 0, 500) && finite(item.carbs, 0, 500) &&
    (item.fiber === null || finite(item.fiber, 0, 500))) : [];
  const customHabits = Array.isArray(raw.customHabits) ? raw.customHabits.filter((item): item is CustomHabit =>
    record(item) && text(item.id, 80) && text(item.label, 60) && typeof item.emoji === "string" && item.emoji.length <= 12) : [];
  const settings = record(raw.settings) ? raw.settings : {};
  const theme = settings.theme === "forest" || settings.theme === "light" || settings.theme === "dark" ? settings.theme : fallback.settings.theme;
  const accent = settings.accent === "green" || settings.accent === "blue" || settings.accent === "amber" ? settings.accent : fallback.settings.accent;
  const waterGoalCandidate = settings.waterGoalMl;
  const waterGoalMl: number | null = typeof waterGoalCandidate === "number" &&
    finite(waterGoalCandidate, 500, 10_000) && Number.isInteger(waterGoalCandidate) ? waterGoalCandidate : null;
  const tipOffsetCandidate = raw.tipOffset;
  const tipOffset = typeof tipOffsetCandidate === "number" &&
    finite(tipOffsetCandidate, 0, 10_000) && Number.isInteger(tipOffsetCandidate) ? tipOffsetCandidate : 0;
  return {
    goals: goals.slice(0, 100), tasks: tasks.slice(0, 500), shoppingList: shoppingList.slice(0, 1000), reminders: reminders.slice(0, 50),
    favorites: Array.isArray(raw.favorites) ? raw.favorites.filter((item): item is string => typeof item === "string" && item.length <= 100).slice(0, 500) : [],
    customFoods: customFoods.slice(0, 300), customHabits: customHabits.slice(0, 30),
    settings: { theme, accent, waterGoalMl },
    tipOffset,
  };
}

export type AppDataCacheSnapshot = { data: AppData; pendingSync: boolean };
export function parseAppDataCache(raw: string | null): AppDataCacheSnapshot | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const value = parsed as Record<string, unknown>;
    const isEnvelope = !!value.data && typeof value.data === "object" && !Array.isArray(value.data);
    return { data: normalizeAppData(isEnvelope ? value.data : value), pendingSync: !isEnvelope || value.pendingSync === true };
  } catch { return null; }
}
export function serializeAppDataCache(data: AppData, pendingSync: boolean): string {
  return JSON.stringify({ data, pendingSync, updatedAt: Date.now() });
}

export async function getAppData(token: string) {
  return apiRequest<{ data: AppData | null; updatedAt: string | null }>("/app-data", { headers: { Authorization: `Bearer ${token}` } });
}
export async function saveAppData(token: string, data: AppData) {
  return apiRequest<{ data: AppData; updatedAt: string }>("/app-data", {
    method: "PUT", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(data),
  });
}
