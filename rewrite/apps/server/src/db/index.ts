import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

// Supabase session pooler (port 5432). Schema changes come from supabase/migrations.
const client = new SQL(url, { max: 10 });
export const db = drizzle({ client, schema });
