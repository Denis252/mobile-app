import "dotenv/config";
import { app } from "./app";
import { db } from "./db";

const port = Number(process.env.PORT || 3000);

async function start() {
  await db.query(`CREATE TABLE IF NOT EXISTS daily_entries (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    entry_date DATE NOT NULL,
    entry_data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, entry_date)
  )`);

  await db.query(`CREATE TABLE IF NOT EXISTS user_app_data (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    app_data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  await db.query(`CREATE TABLE IF NOT EXISTS user_progress (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    progress_data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`ПУТЬ API is listening on http://0.0.0.0:${port}`);
  });

  async function shutdown(signal: string) {
    console.log(`${signal} received. Shutting down...`);
    server.close(async () => {
      await db.end();
      process.exit(0);
    });
  }

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

start().catch((error: unknown) => {
  console.error("Failed to start API:", error instanceof Error ? error.message : "Unknown error");
  process.exit(1);
});
