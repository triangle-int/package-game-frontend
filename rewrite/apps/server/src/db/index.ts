import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import * as schema from "./schema";

// Spike only: SQLite file on disk. Phase 2 moves to Postgres on Supabase.
const sqlite = new Database(process.env.DB_FILE ?? "spike.db", { create: true });
sqlite.exec("PRAGMA journal_mode = WAL;");

export const db = drizzle(sqlite, { schema });

migrate(db, { migrationsFolder: new URL("../../drizzle", import.meta.url).pathname });
