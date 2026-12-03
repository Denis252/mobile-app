import { Router } from "express";
import { z } from "zod";
import { db } from "../db";
import { requireAuth } from "../middleware/auth";
import { isValidIsoDate } from "../utils/date";

const router = Router();
const weightSchema = z.object({
  date: z.string().refine(isValidIsoDate, "Укажите существующую дату в формате ГГГГ-ММ-ДД."),
  kg: z.number().finite().min(20).max(500),
  note: z.string().max(160).optional(),
});
const noteSchema = z.object({
  id: z.string().min(1).max(80),
  date: z.string().refine(isValidIsoDate, "Укажите существующую дату в формате ГГГГ-ММ-ДД."),
  text: z.string().trim().min(1).max(160),
});
const photoSchema = z.object({
  id: z.string().min(1).max(80),
  date: z.string().refine(isValidIsoDate, "Укажите существующую дату в формате ГГГГ-ММ-ДД."),
  dataUrl: z.string().regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/).max(1_200_000),
  weightKg: z.number().finite().min(20).max(500).nullable().optional(),
});
const progressSchema = z.object({
  startWeightKg: z.number().finite().min(20).max(500).nullable(),
  goalWeightKg: z.number().finite().min(20).max(500).nullable(),
  stepGoal: z.number().int().min(500).max(100000),
  weights: z.array(weightSchema).max(1000),
  stepsByDate: z.record(z.string().refine(isValidIsoDate, "Укажите существующую дату."), z.number().int().min(0).max(100000)),
  notes: z.array(noteSchema).max(500),
  photos: z.array(photoSchema).max(12),
});

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const result = await db.query(
      "SELECT progress_data, updated_at FROM user_progress WHERE user_id = $1",
      [req.user!.id],
    );
    res.json({
      data: result.rows[0]?.progress_data ?? null,
      updatedAt: result.rows[0]?.updated_at ?? null,
    });
  } catch (error) { next(error); }
});

router.put("/", async (req, res, next) => {
  const parsed = progressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Проверьте данные прогресса." });
    return;
  }
  try {
    const result = await db.query(
      `INSERT INTO user_progress (user_id, progress_data, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET progress_data = EXCLUDED.progress_data, updated_at = NOW()
       RETURNING updated_at`,
      [req.user!.id, JSON.stringify(parsed.data)],
    );
    res.json({ data: parsed.data, updatedAt: result.rows[0].updated_at });
  } catch (error) { next(error); }
});

export default router;
