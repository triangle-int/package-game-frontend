import { defineConfig } from "drizzle-kit";

// Migrations are plain SQL in rewrite/supabase/migrations. Supabase applies them
// (GitHub integration + Branching); the server never migrates on start.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "../../supabase/migrations",
  migrations: { prefix: "supabase" },
  entities: { roles: { provider: "supabase" } },
});
