import type { NextFunction, Request, Response } from "express";
import type { ApiErrorBody } from "@repo/shared";

interface RateWindow {
  count: number;
  resetAt: number;
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  enabled?: boolean;
}

/**
 * Lightweight sliding-window in-memory rate limiter for REST API protection.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const buckets = new Map<string, RateWindow>();
  const enabled = options.enabled ?? true;

  return (req: Request, res: Response, next: NextFunction): void => {
    if (!enabled || req.path === "/v1/health") {
      next();
      return;
    }

    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const existing = buckets.get(key);

    if (!existing || now >= existing.resetAt) {
      if (buckets.size > 10_000) {
        buckets.clear();
      }
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      res.setHeader("X-RateLimit-Limit", String(options.maxRequests));
      res.setHeader(
        "X-RateLimit-Remaining",
        String(Math.max(0, options.maxRequests - 1)),
      );
      next();
      return;
    }

    existing.count += 1;
    const remaining = Math.max(0, options.maxRequests - existing.count);
    res.setHeader("X-RateLimit-Limit", String(options.maxRequests));
    res.setHeader("X-RateLimit-Remaining", String(remaining));

    if (existing.count > options.maxRequests) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000),
      );
      res.setHeader("Retry-After", String(retryAfterSec));
      const body: ApiErrorBody = {
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: "Too many requests; please try again shortly",
        },
        requestId: String(res.locals.requestId ?? ""),
      };
      res.status(429).json(body);
      return;
    }

    next();
  };
}
