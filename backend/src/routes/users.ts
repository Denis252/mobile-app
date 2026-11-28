import { Router } from "express";
import { z } from "zod";
import { db } from "../db";
import { requireAuth } from "../middleware/auth";

const router = Router();

const profileSchema = z.object({
  name: z.string().trim().min(1, "Имя не может быть пустым.").max(80),
  age: z.number().int().min(1).max(120).nullable(),
  heightCm: z.number().positive().max(300).nullable(),
  weightKg: z.number().positive().max(500).nullable(),
  goal: z.string().max(500),
});

const profileSelect = `id, email, name, age, height_cm, weight_kg, goal`;

function toProfile(row: {
  id: string;
  email: string;
  name: string;
  age: number | null;
  height_cm: string | number | null;
  weight_kg: string | number | null;
  goal: string | null;
}) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    age: row.age,
    heightCm: row.height_cm === null ? null : Number(row.height_cm),
    weightKg: row.weight_kg === null ? null : Number(row.weight_kg),
    goal: row.goal,
  };
}

router.use(requireAuth);

router.get("/me", async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT ${profileSelect} FROM users WHERE id = $1`,
      [req.user!.id],
    );
    if (!result.rows[0]) {
      res.status(404).json({ message: "Пользователь не найден." });
      return;
    }
    res.json(toProfile(result.rows[0]));
  } catch (error) {
    next(error);
  }
});

router.patch("/me", async (req, res, next) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Проверьте данные профиля." });
    return;
  }

  try {
    const { name, age, heightCm, weightKg, goal } = parsed.data;
    const result = await db.query(
      `UPDATE users
       SET name = $1, age = $2, height_cm = $3, weight_kg = $4, goal = $5, updated_at = NOW()
       WHERE id = $6
       RETURNING ${profileSelect}`,
      [name, age, heightCm, weightKg, goal, req.user!.id],
    );
    if (!result.rows[0]) {
      res.status(404).json({ message: "Пользователь не найден." });
      return;
    }
    res.json(toProfile(result.rows[0]));
  } catch (error) {
    next(error);
  }
});

export default router;
