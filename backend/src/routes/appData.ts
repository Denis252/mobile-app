import { Router } from "express";
import { z } from "zod";
import { db } from "../db";
import { requireAuth } from "../middleware/auth";

const router = Router();
const id = z.string().min(1).max(80);
const appDataSchema = z.object({
  goals: z.array(z.object({ id, title: z.string().trim().min(1).max(100), category: z.string().max(40), unit: z.string().max(20), current: z.number().finite().min(0).max(1_000_000), target: z.number().finite().min(0.01).max(1_000_000), done: z.boolean() })).max(100),
  tasks: z.array(z.object({ id, title: z.string().trim().min(1).max(120), done: z.boolean(), goalId: z.string().max(80).optional() })).max(500),
  shoppingList: z.array(z.object({ id, name: z.string().trim().min(1).max(120), amount: z.number().finite().min(0).max(100_000), unit: z.string().max(20), checked: z.boolean(), emoji: z.string().max(12).optional() })).max(1000),
  reminders: z.array(z.object({ id, label: z.string().trim().min(1).max(80), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), enabled: z.boolean() })).max(50),
  favorites: z.array(z.string().max(100)).max(500),
  customFoods: z.array(z.object({ id, name: z.string().trim().min(1).max(120), kcal: z.number().finite().min(0).max(1000), protein: z.number().finite().min(0).max(500), fat: z.number().finite().min(0).max(500), carbs: z.number().finite().min(0).max(500), fiber: z.number().finite().min(0).max(500).nullable() })).max(300),
  customHabits: z.array(z.object({ id, label: z.string().trim().min(1).max(60), emoji: z.string().max(12) })).max(30),
  settings: z.object({ theme: z.enum(["forest", "light", "dark"]), accent: z.enum(["green", "blue", "amber"]), waterGoalMl: z.number().int().min(500).max(10000).nullable() }),
  tipOffset: z.number().int().min(0).max(10000),
});

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const result = await db.query(
      "SELECT app_data, updated_at FROM user_app_data WHERE user_id = $1",
      [req.user!.id],
    );
    res.json({ data: result.rows[0]?.app_data ?? null, updatedAt: result.rows[0]?.updated_at ?? null });
  } catch (error) { next(error); }
});

router.put("/", async (req, res, next) => {
  const parsed = appDataSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Проверьте настройки приложения." });
    return;
  }
  try {
    const result = await db.query(
      `INSERT INTO user_app_data (user_id, app_data, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET app_data = EXCLUDED.app_data, updated_at = NOW()
       RETURNING updated_at`,
      [req.user!.id, JSON.stringify(parsed.data)],
    );
    res.json({ data: parsed.data, updatedAt: result.rows[0].updated_at });
  } catch (error) { next(error); }
});

export default router;
