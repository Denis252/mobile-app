import { apiRequest } from "./api";

export type DailyMeal = {
  id: string;
  name: string;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  meal: string;
  createdAt: number;
  foodId?: string;
  brand?: string;
  grams?: number;
  unit?: string;
  fiber?: number;
};

export type DailyData = {
  waterMl: number;
  mood: string | null;
  energy: number | null;
  habits: string[];
  meals: DailyMeal[];
};

export async function getDailyData(token: string, date: string) {
  return apiRequest<{ date: string; data: DailyData | null; updatedAt: string | null }>(
    `/daily/${date}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
}

export async function saveDailyData(token: string, date: string, data: DailyData) {
  return apiRequest<{ date: string; data: DailyData; updatedAt: string }>(
    `/daily/${date}`,
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    },
  );
}

export async function getDailyRange(token: string, from: string, to: string) {
  return apiRequest<{ entries: Array<{ date: string; data: DailyData; updatedAt: string }> }>(
    `/daily?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
}


export type DailyCacheSnapshot = { data: DailyData; pendingSync: boolean };

export function parseDailyCache(raw: string | null): DailyCacheSnapshot | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const value = parsed as Record<string, unknown>;
    const envelope = !!value.data && typeof value.data === "object" && !Array.isArray(value.data);
    const candidate = (envelope ? value.data : value) as Partial<DailyData>;
    const mood = candidate.mood === "good" || candidate.mood === "normal" || candidate.mood === "low" || candidate.mood === "tense" ? candidate.mood : null;
    const energy = typeof candidate.energy === "number" && Number.isInteger(candidate.energy) && candidate.energy >= 1 && candidate.energy <= 5 ? candidate.energy : null;
    return {
      data: {
        waterMl: typeof candidate.waterMl === "number" && Number.isInteger(candidate.waterMl) && candidate.waterMl >= 0 && candidate.waterMl <= 20_000 ? candidate.waterMl : 0,
        mood, energy,
        habits: Array.isArray(candidate.habits) ? candidate.habits.filter((item): item is string => typeof item === "string" && item.length > 0 && item.length <= 40).slice(0, 33) : [],
        meals: Array.isArray(candidate.meals) ? candidate.meals.filter(item => !!item && typeof item === "object").slice(0, 100) as DailyMeal[] : [],
      },
      pendingSync: !envelope || value.pendingSync === true,
    };
  } catch { return null; }
}

export function serializeDailyCache(data: DailyData, pendingSync: boolean): string {
  return JSON.stringify({ data, pendingSync, updatedAt: Date.now() });
}
