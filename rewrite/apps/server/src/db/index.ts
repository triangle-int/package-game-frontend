import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";
import { migrate } from "drizzle-orm/bun-sql/migrator";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

// Long-running server: use Supabase's session pooler (port 5432) or a direct
// connection, so prepared statements work.
const client = new SQL(url, { max: 10 });

export const db = drizzle({ client, schema });

await migrate(db, { migrationsFolder: new URL("../../drizzle", import.meta.url).pathname });
