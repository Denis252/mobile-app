
import { Pool } from "pg";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not configured");
}

const ca = readFileSync(
  resolve(process.cwd(), "prod-ca-2021.crt"),
  "utf8"
);

export const db = new Pool({
  connectionString,
  ssl: {
    ca,
    rejectUnauthorized: true,
  },
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

db.on("error", (error) => {
  console.error("Unexpected database error:", error);
});
