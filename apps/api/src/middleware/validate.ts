import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { HttpError } from "./requestContext.js";

export interface ValidationSchemas<
  TQuery = unknown,
  TParams = unknown,
  TBody = unknown,
> {
  query?: ZodType<TQuery>;
  params?: ZodType<TParams>;
  body?: ZodType<TBody>;
}

export interface ValidatedLocals<
  TQuery = unknown,
  TParams = unknown,
  TBody = unknown,
> {
  query: TQuery;
  params: TParams;
  body: TBody;
}

function collectZodFieldErrors(
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>,
): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of issues) {
    const key =
      issue.path.length > 0 ? issue.path.map(String).join(".") : "_root";
    const existing = fieldErrors[key] ?? [];
    existing.push(issue.message);
    fieldErrors[key] = existing;
  }
  return fieldErrors;
}

/**
 * Express 5 compatible Zod validation middleware.
 * Stores validated results in `res.locals.validated` without mutating read-only `req.query`.
 */
export function validateRequest<
  TQuery = unknown,
  TParams = unknown,
  TBody = unknown,
>(schemas: ValidationSchemas<TQuery, TParams, TBody>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const validated: Partial<ValidatedLocals<TQuery, TParams, TBody>> = {};

    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        next(
          new HttpError(
            400,
            "VALIDATION_ERROR",
            "Invalid route parameters",
            collectZodFieldErrors(parsed.error.issues),
          ),
        );
        return;
      }
      validated.params = parsed.data;
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        next(
          new HttpError(
            400,
            "VALIDATION_ERROR",
            "Invalid query parameters",
            collectZodFieldErrors(parsed.error.issues),
          ),
        );
        return;
      }
      validated.query = parsed.data;
    }

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body);
      if (!parsed.success) {
        next(
          new HttpError(
            400,
            "VALIDATION_ERROR",
            "Invalid request payload",
            collectZodFieldErrors(parsed.error.issues),
          ),
        );
        return;
      }
      validated.body = parsed.data;
    }

    res.locals.validated = validated;
    next();
  };
}
