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
  appBaseUrl: string;
  sessionSecret: string;
  googleClientId: string;
  googleClientSecret: string;
  githubClientId: string;
  githubClientSecret: string;
  allowDevAuthFallback: boolean;
}

export function loadConfig(): AppConfig {
  const port = Number(process.env.PORT ?? "3001");
  const rawCors = process.env.CORS_ORIGIN ?? "http://localhost:3000";
  const corsOrigins = rawCors
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const nodeEnv = process.env.NODE_ENV ?? "development";

  return {
    nodeEnv,
    port: Number.isFinite(port) && port > 0 ? port : 3001,
    corsOrigins,
    rateLimitWindowMs: 60_000,
    rateLimitMaxRequests: Number(process.env.RATE_LIMIT_MAX ?? "600"),
    appBaseUrl: (process.env.APP_BASE_URL ?? "http://localhost:3000").replace(
      /\/$/,
      "",
    ),
    sessionSecret:
      process.env.SESSION_SECRET ?? "frames-local-dev-session-secret-change-me",
    googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    githubClientId: process.env.GITHUB_CLIENT_ID ?? "",
    githubClientSecret: process.env.GITHUB_CLIENT_SECRET ?? "",
    allowDevAuthFallback:
      nodeEnv !== "production" || process.env.ALLOW_DEV_OAUTH_DEMO === "true",
  };
}
