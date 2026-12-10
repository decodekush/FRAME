import type { NextFunction, Request, Response } from "express";
import type { AuthUserDto } from "@repo/shared";
import { loadConfig } from "../config/env.js";
import { getUserFromRequest } from "../services/authService.js";
import { HttpError } from "./requestContext.js";

export async function attachAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const config = loadConfig();
    const user = await getUserFromRequest(req, config);
    res.locals.authUser = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuthMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  const user = res.locals.authUser as AuthUserDto | null | undefined;
  if (!user) {
    next(
      new HttpError(
        401,
        "AUTH_REQUIRED",
        "Sign in with Google or GitHub to access this feature",
      ),
    );
    return;
  }
  next();
}
