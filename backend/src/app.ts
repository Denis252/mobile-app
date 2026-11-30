import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import authRoutes from "./routes/auth";
import userRoutes from "./routes/users";
import dailyRoutes from "./routes/daily";
import progressRoutes from "./routes/progress";
import appDataRoutes from "./routes/appData";
import { db } from "./db";

export const app = express();

const allowedOrigins = process.env.CORS_ORIGIN
  ?.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin: allowedOrigins?.length ? allowedOrigins : true,
  methods: ["GET", "POST", "PUT", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express.json({ limit: "16mb" }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Слишком много попыток. Попробуйте позже." },
});

app.get("/api/health", async (_req, res) => {
  try {
    await db.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch {
    res.status(503).json({ status: "error", database: "unavailable" });
  }
});

app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/daily", dailyRoutes);
app.use("/api/progress", progressRoutes);
app.use("/api/app-data", appDataRoutes);

app.use((_req, res) => {
  res.status(404).json({ message: "Маршрут не найден." });
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error("API error:", error instanceof Error ? error.message : "Unknown error");
  res.status(500).json({ message: "Внутренняя ошибка сервера." });
});
