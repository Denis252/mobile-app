import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { db } from "../db";

const router = Router();
const jwtSecret = process.env.JWT_SECRET!;
const expiresIn = (process.env.JWT_EXPIRES_IN || "7d") as jwt.SignOptions["expiresIn"];

const registerSchema = z.object({
  name: z.string().trim().min(1, "Укажите имя.").max(80),
  email: z.string().trim().email("Укажите корректную электронную почту.").max(254),
  password: z.string().min(8, "Пароль должен содержать не менее 8 символов.").max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

function createAccessToken(user: { id: string; email: string }) {
  return jwt.sign({ email: user.email }, jwtSecret, {
    algorithm: "HS256",
    subject: user.id,
    expiresIn,
  });
}

function publicUser(row: {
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

router.post("/register", async (req, res, next) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Проверьте введённые данные." });
    return;
  }

  const name = parsed.data.name;
  const email = parsed.data.email.toLowerCase();
  try {
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const result = await db.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, email, name, age, height_cm, weight_kg, goal`,
      [name, email, passwordHash],
    );
    const user = publicUser(result.rows[0]);
    res.status(201).json({ accessToken: createAccessToken(user), user });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      res.status(409).json({ message: "Аккаунт с такой почтой уже существует." });
      return;
    }
    next(error);
  }
});

router.post("/login", async (req, res, next) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Введите корректную почту и пароль." });
    return;
  }

  try {
    const email = parsed.data.email.toLowerCase();
    const result = await db.query(
      "SELECT id, email, name, age, height_cm, weight_kg, goal, password_hash FROM users WHERE email = $1",
      [email],
    );
    const row = result.rows[0];
    const valid = row ? await bcrypt.compare(parsed.data.password, row.password_hash) : false;
    if (!row || !valid) {
      res.status(401).json({ message: "Неверная почта или пароль." });
      return;
    }
    const user = publicUser(row);
    res.json({ accessToken: createAccessToken(user), user });
  } catch (error) {
    next(error);
  }
});

export default router;
