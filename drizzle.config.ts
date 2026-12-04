import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

// Match Next.js environment loading, including .env.local. Never hard-code a
// local database in migration configuration used for a public deployment.
loadEnvConfig(process.cwd());
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required for Drizzle migrations");

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  dbCredentials: { url: databaseUrl },
});
