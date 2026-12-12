"use client";

import { useId, useState } from "react";
import type { AuthProvider, AuthUserDto } from "@repo/shared";
import { Award, Coins, Flame, Github, ShieldCheck } from "lucide-react";
import { ApiClientError, devLogin } from "../lib/api-client";
import { ModalDialog } from "./ModalDialog";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  oauthProviders: {
    googleConfigured: boolean;
    githubConfigured: boolean;
    devFallbackEnabled: boolean;
  };
  onSignedIn: (user: AuthUserDto) => void;
}

export function AuthModal({
  isOpen,
  onClose,
  oauthProviders,
  onSignedIn,
}: AuthModalProps) {
  const nameInputId = useId();
  const emailInputId = useId();

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [submittingProvider, setSubmittingProvider] =
    useState<AuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFallbackSignIn = async (provider: AuthProvider) => {
    setSubmittingProvider(provider);
    setError(null);
    try {
      const response = await devLogin({
        provider,
        name: displayName.trim() || undefined,
        email: email.trim() || undefined,
      });
      onSignedIn(response.user);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to sign in right now. Please try again.",
      );
    } finally {
      setSubmittingProvider(null);
    }
  };

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} title="Sign In to Frames">
      <div className="space-y-5 text-sm text-zinc-300">
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 text-center text-xs">
          <div>
            <Flame className="mx-auto h-4 w-4 text-orange-400" aria-hidden="true" />
            <div className="mt-1 font-semibold text-zinc-100">Daily Streaks</div>
          </div>
          <div>
            <Coins className="mx-auto h-4 w-4 text-amber-300" aria-hidden="true" />
            <div className="mt-1 font-semibold text-zinc-100">+10 Coins / Win</div>
          </div>
          <div>
            <Award className="mx-auto h-4 w-4 text-emerald-300" aria-hidden="true" />
            <div className="mt-1 font-semibold text-zinc-100">Milestone Badges</div>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-zinc-400">
          Sync your daily movie solves, inspect your LeetCode-style calendar, unlock
          missed days for <strong className="text-zinc-200">70 coins</strong>, and
          rank on the global leaderboard.
        </p>

        <div className="space-y-2.5">
          {oauthProviders.googleConfigured ? (
            <form action="/api/v1/auth/google" method="get">
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-zinc-950 shadow transition hover:bg-zinc-200"
              >
                <span
                  aria-hidden="true"
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-950 text-xs font-bold text-white"
                >
                  G
                </span>
                Continue with Google
              </button>
            </form>
          ) : (
            <button
              type="button"
              disabled={!oauthProviders.devFallbackEnabled || submittingProvider !== null}
              onClick={() => void handleFallbackSignIn("google")}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-zinc-950 shadow transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span
                aria-hidden="true"
                className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-950 text-xs font-bold text-white"
              >
                G
              </span>
              {submittingProvider === "google"
                ? "Signing in with Google..."
                : "Continue with Google (Local Fallback)"}
            </button>
          )}

          {oauthProviders.githubConfigured ? (
            <form action="/api/v1/auth/github" method="get">
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-50 shadow transition hover:bg-zinc-800"
              >
                <Github className="h-4 w-4" aria-hidden="true" />
                Continue with GitHub
              </button>
            </form>
          ) : (
            <button
              type="button"
              disabled={!oauthProviders.devFallbackEnabled || submittingProvider !== null}
              onClick={() => void handleFallbackSignIn("github")}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-50 shadow transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Github className="h-4 w-4" aria-hidden="true" />
              {submittingProvider === "github"
                ? "Signing in with GitHub..."
                : "Continue with GitHub (Local Fallback)"}
            </button>
          )}
        </div>

        {oauthProviders.devFallbackEnabled &&
          (!oauthProviders.googleConfigured || !oauthProviders.githubConfigured) && (
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                <ShieldCheck className="h-4 w-4 text-zinc-300" aria-hidden="true" />
                Local Session Sandbox Profile (Optional)
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={nameInputId}
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400"
                  >
                    Display Name
                  </label>
                  <input
                    id={nameInputId}
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Cinephile Name"
                    className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor={emailInputId}
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400"
                  >
                    Email Address
                  </label>
                  <input
                    id={emailInputId}
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="player@frames.local"
                    className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
              </div>
            </div>
          )}

        {error && (
          <p role="alert" className="text-xs font-medium text-rose-300">
            {error}
          </p>
        )}
      </div>
    </ModalDialog>
  );
}
