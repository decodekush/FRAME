import { z } from "zod";
import { MAX_GUESSES, formatUtcDate, parseUtcDate } from "./game-engine.js";
import { hasControlCharacters } from "./normalize.js";

const DATE_FORMAT_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_FORMAT_PATTERN.test(dateStr)) return false;
  const parsed = parseUtcDate(dateStr);
  if (Number.isNaN(parsed.getTime())) return false;
  return formatUtcDate(parsed) === dateStr;
}

export function isAllowedPuzzleDate(
  dateStr: string,
  referenceNow: Date = new Date(),
): boolean {
  if (!isValidCalendarDate(dateStr)) return false;
  // Allow from 2026-01-01 up to +1 UTC day to accommodate international timezones
  const minDate = parseUtcDate("2026-01-01").getTime();
  const maxDate = referenceNow.getTime() + 86_400_000;
  const target = parseUtcDate(dateStr).getTime();
  return target >= minDate && target <= maxDate;
}

export const puzzleDateSchema = z
  .string()
  .trim()
  .refine(isValidCalendarDate, {
    message: "Date must be a valid calendar date in YYYY-MM-DD format",
  });

export const searchQuerySchema = z
  .object({
    q: z
      .string({ error: "Search query 'q' is required" })
      .refine((val) => !hasControlCharacters(val), {
        message: "Search query contains invalid control characters",
      })
      .transform((val) => val.trim())
      .refine((val) => val.length >= 1, {
        message: "Search query must be at least 1 character",
      })
      .refine((val) => val.length <= 100, {
        message: "Search query must not exceed 100 characters",
      }),
    limit: z.coerce
      .number()
      .int({ message: "limit must be an integer" })
      .min(1, { message: "limit must be at least 1" })
      .max(25, { message: "limit must not exceed 25" })
      .default(10),
    yearFrom: z.coerce
      .number()
      .int()
      .min(1900)
      .max(2035)
      .optional(),
    yearTo: z.coerce
      .number()
      .int()
      .min(1900)
      .max(2035)
      .optional(),
  })
  .refine(
    (data) =>
      data.yearFrom === undefined ||
      data.yearTo === undefined ||
      data.yearFrom <= data.yearTo,
    {
      message: "yearFrom must be less than or equal to yearTo",
      path: ["yearFrom"],
    },
  );

export const dailyPuzzleQuerySchema = z.object({
  date: puzzleDateSchema.optional(),
});

export const guessSubmissionSchema = z.object({
  movieId: z
    .string({ error: "movieId is required" })
    .trim()
    .regex(SAFE_ID_PATTERN, {
      message: "movieId must be 1-64 alphanumeric, underscore, or hyphen characters",
    }),
  puzzleDate: puzzleDateSchema.optional(),
  guessNumber: z.coerce
    .number()
    .int({ message: "guessNumber must be an integer" })
    .min(1, { message: `guessNumber must be between 1 and ${MAX_GUESSES}` })
    .max(MAX_GUESSES, {
      message: `guessNumber must be between 1 and ${MAX_GUESSES}`,
    })
    .default(1),
});

export const archiveQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(14),
});

export const calendarQuerySchema = z.object({
  year: z.coerce.number().int().min(2026).max(2035).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
});

export const unlockMissedDaySchema = z.object({
  date: puzzleDateSchema,
});

export const requestHintSchema = z.object({
  puzzleDate: puzzleDateSchema.optional(),
});

export const devAuthLoginSchema = z.object({
  provider: z.enum(["google", "github"]),
  email: z.string().trim().email().max(120).optional(),
  name: z.string().trim().min(2).max(60).optional(),
});

export const movieIdParamSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(SAFE_ID_PATTERN, {
      message: "Movie id must be 1-64 alphanumeric, underscore, or hyphen characters",
    }),
});

export type SearchQueryInput = z.infer<typeof searchQuerySchema>;
export type GuessSubmissionInput = z.infer<typeof guessSubmissionSchema>;
export type ArchiveQueryInput = z.infer<typeof archiveQuerySchema>;
export type CalendarQueryInput = z.infer<typeof calendarQuerySchema>;
export type UnlockMissedDayInput = z.infer<typeof unlockMissedDaySchema>;
export type RequestHintInput = z.infer<typeof requestHintSchema>;
export type DevAuthLoginInput = z.infer<typeof devAuthLoginSchema>;
