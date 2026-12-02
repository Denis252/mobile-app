import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";

const jwtSecret = process.env.JWT_SECRET ?? "";

if (
  jwtSecret.length < 32 ||
  jwtSecret === "replace-this-with-a-random-secret-at-least-32-characters" ||
  jwtSecret.trim() !== jwtSecret
) {
  throw new Error("JWT_SECRET must be a private random value of at least 32 characters; the example placeholder is not allowed.");
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.header("authorization");
  const [scheme, token] = header?.split(" ") ?? [];

  if (scheme !== "Bearer" || !token) {
    res.status(401).json({ message: "Требуется авторизация." });
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret, { algorithms: ["HS256"] }) as JwtPayload;
    if (typeof payload.sub !== "string" || typeof payload.email !== "string") {
      res.status(401).json({ message: "Недействительный токен." });
      return;
    }
    req.user = { id: payload.sub, email: payload.email };
    next();
  } catch {
    res.status(401).json({ message: "Срок действия токена истёк или токен недействителен." });
  }
}
