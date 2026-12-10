import compression from "compression";
import cors from "cors";
import express, { type Express } from "express";
import { loadConfig, type AppConfig } from "./config/env.js";
import { createRateLimiter } from "./middleware/rateLimit.js";
import {
  errorHandler,
  notFoundHandler,
  requestContextMiddleware,
} from "./middleware/requestContext.js";
import { v1Router } from "./routes/v1.js";

export interface CreateAppOptions {
  config?: Partial<AppConfig>;
  enableRateLimit?: boolean;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const baseConfig = loadConfig();
  const config: AppConfig = {
    ...baseConfig,
    ...options.config,
  };

  const app = express();
  app.disable("x-powered-by");

  app.use(requestContextMiddleware);
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: true,
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Accept", "X-Request-Id"],
      exposedHeaders: [
        "X-Request-Id",
        "X-Response-Time",
        "X-Search-Latency-Ms",
        "ETag",
      ],
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: "16kb" }));

  app.get("/", (_req, res) => {
    res.json({
      service: "frames-api",
      version: "1.0.0",
      docs: "/api/v1/health",
    });
  });

  app.use(
    "/api",
    createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      maxRequests: config.rateLimitMaxRequests,
      enabled: options.enableRateLimit ?? config.nodeEnv !== "test",
    }),
  );

  app.use("/api/v1", v1Router);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
