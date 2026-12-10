import { createHash, randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { db } from "@repo/db";
import {
  formatUtcDate,
  type AuthProvider,
  type AuthUserDto,
} from "@repo/shared";
import type { AppConfig } from "../config/env.js";

export const SESSION_COOKIE_NAME = "frames_session";
export const OAUTH_STATE_COOKIE_NAME = "frames_oauth_state";
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export function parseCookieHeader(
  headerValue: string | undefined,
): Record<string, string> {
  if (!headerValue) return {};
  const cookies: Record<string, string> = {};
  for (const part of headerValue.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (key) {
      cookies[key] = decodeURIComponent(val);
    }
  }
  return cookies;
}

export function hashToken(rawToken: string, secret: string): string {
  return createHash("sha256").update(`${secret}:${rawToken}`).digest("hex");
}

function makeUsernameFromEmail(email: string, name: string): string {
  const baseSource = name.trim() || email.split("@")[0] || "cinephile";
  const slug = baseSource
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 18);
  const suffix = randomBytes(2).toString("hex");
  return `${slug || "player"}_${suffix}`;
}

export async function toAuthUserDto(userId: string): Promise<AuthUserDto | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    include: {
      accounts: { select: { provider: true } },
    },
  });
  if (!user) return null;

  const providers = Array.from(
    new Set(
      user.accounts
        .map((a) => a.provider)
        .filter((p): p is AuthProvider => p === "google" || p === "github"),
    ),
  );

  return {
    id: user.id,
    email: user.email,
    name: user.name ?? user.username ?? "Movie Buff",
    username: user.username ?? user.email.split("@")[0] ?? "player",
    avatarUrl:
      user.avatarUrl ??
      `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(user.name ?? user.email)}`,
    providers,
    coins: user.coins,
    currentStreak: user.currentStreak,
    maxStreak: user.maxStreak,
    totalScore: user.totalScore,
    totalWins: user.totalWins,
    totalPlayed: user.totalPlayed,
    lastSolvedDate: user.lastSolvedDate
      ? formatUtcDate(user.lastSolvedDate)
      : null,
  };
}

export async function upsertOAuthUser(input: {
  provider: AuthProvider;
  providerAccountId: string;
  email: string;
  name: string;
  avatarUrl?: string;
  accessToken?: string;
}): Promise<AuthUserDto> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const existingAccount = await db.account.findUnique({
    where: {
      provider_providerAccountId: {
        provider: input.provider,
        providerAccountId: input.providerAccountId,
      },
    },
    select: { userId: true },
  });

  let userId: string;

  if (existingAccount) {
    userId = existingAccount.userId;
    await db.user.update({
      where: { id: userId },
      data: {
        name: input.name,
        avatarUrl: input.avatarUrl ?? undefined,
      },
    });
  } else {
    const existingByEmail = await db.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, name: true, avatarUrl: true },
    });

    if (existingByEmail) {
      userId = existingByEmail.id;
      await db.user.update({
        where: { id: userId },
        data: {
          name: existingByEmail.name ?? input.name,
          avatarUrl: existingByEmail.avatarUrl ?? input.avatarUrl ?? undefined,
        },
      });
    } else {
      const created = await db.user.create({
        data: {
          email: normalizedEmail,
          name: input.name,
          username: makeUsernameFromEmail(normalizedEmail, input.name),
          avatarUrl:
            input.avatarUrl ??
            `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(input.name)}`,
        },
      });
      userId = created.id;
    }

    await db.account.create({
      data: {
        userId,
        provider: input.provider,
        providerAccountId: input.providerAccountId,
        accessToken: input.accessToken ?? null,
      },
    });
  }

  const dto = await toAuthUserDto(userId);
  if (!dto) {
    throw new Error("Failed to load authenticated user after upsert");
  }
  return dto;
}

export async function createSessionAndSetCookie(
  userId: string,
  res: Response,
  config: AppConfig,
): Promise<void> {
  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(rawToken, config.sessionSecret);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
    },
  });

  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.nodeEnv === "production" && config.appBaseUrl.startsWith("https://"),
    maxAge: SESSION_TTL_MS,
    path: "/",
  });
}

export async function getUserFromRequest(
  req: Request,
  config: AppConfig,
): Promise<AuthUserDto | null> {
  const cookies = parseCookieHeader(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken, config.sessionSecret);
  const session = await db.session.findUnique({
    where: { tokenHash },
    select: { id: true, userId: true, expiresAt: true },
  });

  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await db.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  return toAuthUserDto(session.userId);
}

export async function clearSessionFromRequest(
  req: Request,
  res: Response,
  config: AppConfig,
): Promise<void> {
  const cookies = parseCookieHeader(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (rawToken) {
    const tokenHash = hashToken(rawToken, config.sessionSecret);
    await db.session.deleteMany({ where: { tokenHash } });
  }

  res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
}

export function buildGoogleAuthorizeUrl(
  config: AppConfig,
  state: string,
): string {
  const redirectUri = `${config.appBaseUrl}/api/v1/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function buildGithubAuthorizeUrl(
  config: AppConfig,
  state: string,
): string {
  const redirectUri = `${config.appBaseUrl}/api/v1/auth/github/callback`;
  const params = new URLSearchParams({
    client_id: config.githubClientId,
    redirect_uri: redirectUri,
    scope: "read:user user:email",
    state,
  });
  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

export async function exchangeGoogleCodeForProfile(
  config: AppConfig,
  code: string,
): Promise<{
  providerAccountId: string;
  email: string;
  name: string;
  avatarUrl?: string;
  accessToken: string;
}> {
  const redirectUri = `${config.appBaseUrl}/api/v1/auth/google/callback`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.googleClientId,
      client_secret: config.googleClientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) {
    throw new Error("Google token exchange failed");
  }
  const tokens = (await tokenRes.json()) as { access_token?: string };
  if (!tokens.access_token) {
    throw new Error("Google access token missing");
  }

  const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!userRes.ok) {
    throw new Error("Google userinfo lookup failed");
  }
  const profile = (await userRes.json()) as {
    sub: string;
    email: string;
    name?: string;
    picture?: string;
  };
  return {
    providerAccountId: profile.sub,
    email: profile.email,
    name: profile.name ?? profile.email.split("@")[0] ?? "Google Player",
    avatarUrl: profile.picture,
    accessToken: tokens.access_token,
  };
}

export async function exchangeGithubCodeForProfile(
  config: AppConfig,
  code: string,
): Promise<{
  providerAccountId: string;
  email: string;
  name: string;
  avatarUrl?: string;
  accessToken: string;
}> {
  const redirectUri = `${config.appBaseUrl}/api/v1/auth/github/callback`;
  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: config.githubClientId,
      client_secret: config.githubClientSecret,
      code,
      redirect_uri: redirectUri,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error("GitHub token exchange failed");
  }
  const tokens = (await tokenRes.json()) as { access_token?: string };
  if (!tokens.access_token) {
    throw new Error("GitHub access token missing");
  }

  const userRes = await fetch("https://api.github.com/user", {
    headers: {
      Authorization: `Bearer ${tokens.access_token}`,
      Accept: "application/vnd.github+json",
    },
  });
  if (!userRes.ok) {
    throw new Error("GitHub user lookup failed");
  }
  const profile = (await userRes.json()) as {
    id: number;
    login: string;
    name?: string | null;
    email?: string | null;
    avatar_url?: string;
  };

  let email = profile.email ?? "";
  if (!email) {
    const emailRes = await fetch("https://api.github.com/user/emails", {
      headers: {
        Authorization: `Bearer ${tokens.access_token}`,
        Accept: "application/vnd.github+json",
      },
    });
    if (emailRes.ok) {
      const emails = (await emailRes.json()) as Array<{
        email: string;
        primary: boolean;
        verified: boolean;
      }>;
      const primary = emails.find((e) => e.primary && e.verified) ?? emails[0];
      email = primary?.email ?? `${profile.login}@users.noreply.github.com`;
    } else {
      email = `${profile.login}@users.noreply.github.com`;
    }
  }

  return {
    providerAccountId: String(profile.id),
    email,
    name: profile.name || profile.login,
    avatarUrl: profile.avatar_url,
    accessToken: tokens.access_token,
  };
}
