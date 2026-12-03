import { apiRequest } from "./api";

export type WeightEntry = { date: string; kg: number; note?: string };
export type ProgressNote = { id: string; date: string; text: string };
export type ProgressPhoto = { id: string; date: string; dataUrl: string; weightKg?: number | null };
export type ProgressData = {
  startWeightKg: number | null;
  goalWeightKg: number | null;
  stepGoal: number;
  weights: WeightEntry[];
  stepsByDate: Record<string, number>;
  notes: ProgressNote[];
  photos: ProgressPhoto[];
};

export const emptyProgress = (): ProgressData => ({
  startWeightKg: null, goalWeightKg: null, stepGoal: 8000,
  weights: [], stepsByDate: {}, notes: [], photos: [],
});

export async function getProgress(token: string) {
  return apiRequest<{ data: ProgressData | null; updatedAt: string | null }>("/progress", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function saveProgress(token: string, data: ProgressData) {
  return apiRequest<{ data: ProgressData; updatedAt: string }>("/progress", {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  });
}
