import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { ApiErrorBody } from "@repo/shared";

export class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: Record<string, string[]>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function requestContextMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const incomingId = req.header("x-request-id");
  const requestId =
    incomingId && /^[a-zA-Z0-9_-]{1,64}$/.test(incomingId)
      ? incomingId
      : randomUUID();

  res.locals.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

  const startNs = process.hrtime.bigint();
  const originalWriteHead = res.writeHead;

  res.writeHead = function patchedWriteHead(
    this: Response,
    ...args: unknown[]
  ) {
    if (!res.headersSent && !res.getHeader("X-Response-Time")) {
      const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
      res.setHeader("X-Response-Time", `${elapsedMs.toFixed(2)}ms`);
    }
    return Reflect.apply(originalWriteHead, this, args) as Response;
  } as typeof res.writeHead;

  next();
}

export function notFoundHandler(req: Request, res: Response): void {
  const body: ApiErrorBody = {
    error: {
      code: "ROUTE_NOT_FOUND",
      message: `No handler for ${req.method} ${req.originalUrl}`,
    },
    requestId: String(res.locals.requestId ?? ""),
  };
  res.status(404).json(body);
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = String(res.locals.requestId ?? "");

  if (err instanceof HttpError) {
    const body: ApiErrorBody = {
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
      requestId,
    };
    res.status(err.statusCode).json(body);
    return;
  }

  if (
    err &&
    typeof err === "object" &&
    "type" in err &&
    (err as { type?: string }).type === "entity.parse.failed"
  ) {
    const body: ApiErrorBody = {
      error: {
        code: "INVALID_JSON",
        message: "Request body contains malformed JSON",
      },
      requestId,
    };
    res.status(400).json(body);
    return;
  }

  if (process.env.NODE_ENV !== "test") {
    console.error(`[API Error] requestId=${requestId}`, err);
  }

  const body: ApiErrorBody = {
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected server error occurred",
    },
    requestId,
  };
  res.status(500).json(body);
}
