import { Router } from "express";
import { z } from "zod";
import { db } from "../db";
import { requireAuth } from "../middleware/auth";
import { isValidIsoDate } from "../utils/date";

const router = Router();
const daySchema = z.object({
  waterMl: z.number().int().min(0).max(20000),
  mood: z.enum(["good", "normal", "low", "tense"]).nullable(),
  energy: z.number().int().min(1).max(5).nullable(),
  habits: z.array(z.string().min(1).max(40)).max(30),
  meals: z.array(z.object({
    id: z.string().min(1).max(80),
    name: z.string().trim().min(1).max(160),
    kcal: z.number().finite().min(0).max(5000),
    protein: z.number().finite().min(0).max(500),
    fat: z.number().finite().min(0).max(500),
    carbs: z.number().finite().min(0).max(500),
    meal: z.enum(["Завтрак", "Обед", "Ужин", "Перекус"]),
    createdAt: z.number().int().positive(),
    foodId: z.string().max(80).optional(),
    brand: z.string().max(120).optional(),
    grams: z.number().finite().min(0).max(10000).optional(),
    unit: z.string().max(12).optional(),
    fiber: z.number().finite().min(0).max(500).optional(),
  })).max(100),
});

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  const from = String(req.query.from || "");
  const to = String(req.query.to || "");
  if (!isValidIsoDate(from) || !isValidIsoDate(to) || from > to) {
    res.status(400).json({ message: "Укажите корректный диапазон дат from и to." });
    return;
  }
  const rangeDays = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
  if (rangeDays > 3660) {
    res.status(400).json({ message: "За один запрос можно получить не более 10 лет истории." });
    return;
  }
  try {
    const result = await db.query(
      "SELECT entry_date, entry_data, updated_at FROM daily_entries WHERE user_id = $1 AND entry_date BETWEEN $2::date AND $3::date ORDER BY entry_date ASC",
      [req.user!.id, from, to],
    );
    res.json({ entries: result.rows.map(row => ({
      date: row.entry_date.toISOString ? row.entry_date.toISOString().slice(0, 10) : String(row.entry_date).slice(0, 10),
      data: row.entry_data,
      updatedAt: row.updated_at,
    })) });
  } catch (error) { next(error); }
});

router.get("/:date", async (req, res, next) => {
  if (!isValidIsoDate(req.params.date)) {
    res.status(400).json({ message: "Неверный формат даты. Используйте ГГГГ-ММ-ДД." });
    return;
  }
  try {
    const result = await db.query(
      "SELECT entry_data, updated_at FROM daily_entries WHERE user_id = $1 AND entry_date = $2::date",
      [req.user!.id, req.params.date],
    );
    if (!result.rows[0]) {
      res.json({ date: req.params.date, data: null, updatedAt: null });
      return;
    }
    res.json({
      date: req.params.date,
      data: result.rows[0].entry_data,
      updatedAt: result.rows[0].updated_at,
    });
  } catch (error) {
    next(error);
  }
});

router.put("/:date", async (req, res, next) => {
  if (!datePattern.test(req.params.date)) {
    res.status(400).json({ message: "Неверный формат даты. Используйте ГГГГ-ММ-ДД." });
    return;
  }
  const parsed = daySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Проверьте данные дня." });
    return;
  }
  try {
    const result = await db.query(
      `INSERT INTO daily_entries (user_id, entry_date, entry_data, updated_at)
       VALUES ($1, $2::date, $3::jsonb, NOW())
       ON CONFLICT (user_id, entry_date)
       DO UPDATE SET entry_data = EXCLUDED.entry_data, updated_at = NOW()
       RETURNING updated_at`,
      [req.user!.id, req.params.date, JSON.stringify(parsed.data)],
    );
    res.json({ date: req.params.date, data: parsed.data, updatedAt: result.rows[0].updated_at });
  } catch (error) {
    next(error);
  }
});

export default router;
