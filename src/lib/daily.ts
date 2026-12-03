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
