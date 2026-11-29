import "dotenv/config";
import { app } from "./app";
import { db } from "./db";

const port = Number(process.env.PORT || 3000);
async function start() {\n  await db.query(`CREATE TABLE IF NOT EXISTS daily_entries (\n    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n    entry_date DATE NOT NULL,\n    entry_data JSONB NOT NULL,\n    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),\n    PRIMARY KEY (user_id, entry_date)\n  )`);\n  const server = app.listen(port, "0.0.0.0", () => {
  console.log(`ПУТЬ API is listening on http://0.0.0.0:${port}`);
});

