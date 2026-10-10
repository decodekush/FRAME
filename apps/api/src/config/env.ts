import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(currentDir, "../..");
const repoRoot = path.resolve(apiRoot, "../..");

// Load environment files without overriding externally provided environment variables.
dotenv.config({ path: path.join(apiRoot, ".env"), override: false });
dotenv.config({ path: path.join(repoRoot, ".env"), override: false });
dotenv.config({
  path: path.join(repoRoot, "packages/db/.env"),
  override: false,
});

export interface AppConfig {
  nodeEnv: string;
  port: number;
  corsOrigins: string[];
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
}

export function loadConfig(): AppConfig {
  const port = Number(process.env.PORT ?? "3001");
  const rawCors = process.env.CORS_ORIGIN ?? "http://localhost:3000";
  const corsOrigins = rawCors
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    nodeEnv: process.env.NODE_ENV ?? "development",
    port: Number.isFinite(port) && port > 0 ? port : 3001,
    corsOrigins,
    rateLimitWindowMs: 60_000,
    rateLimitMaxRequests: Number(process.env.RATE_LIMIT_MAX ?? "600"),
  };
}
