"use client";

import Image from "next/image";
import { useState } from "react";

interface MoviePosterProps {
  movieId: string;
  title: string;
  posterUrl?: string | null;
  industry?: string;
  size?: "xs" | "sm" | "md" | "lg";
  priority?: boolean;
  decorative?: boolean;
}

const SIZE_MAP = {
  xs: { width: 28, height: 42, className: "h-[42px] w-[28px] rounded-md" },
  sm: { width: 38, height: 56, className: "h-[56px] w-[38px] rounded-lg" },
  md: { width: 52, height: 78, className: "h-[78px] w-[52px] rounded-xl" },
  lg: { width: 92, height: 138, className: "h-[138px] w-[92px] rounded-xl" },
} as const;

export function MoviePoster({
  movieId,
  title,
  posterUrl,
  industry,
  size = "sm",
  priority = false,
  decorative = false,
}: MoviePosterProps) {
  const [failed, setFailed] = useState(false);
  const spec = SIZE_MAP[size];
  const src = posterUrl && posterUrl.length > 0 ? posterUrl : `/api/v1/movies/${movieId}/poster`;
  const isBollywood = industry === "Bollywood";

  if (failed) {
    return (
      <div
        aria-hidden="true"
        className={`flex shrink-0 flex-col items-center justify-center border font-bold tracking-tight ${spec.className} ${
          isBollywood
            ? "border-rose-500/35 bg-zinc-900 text-rose-200"
            : "border-zinc-700 bg-zinc-900 text-zinc-300"
        }`}
      >
        <span className="text-xs uppercase">{title.slice(0, 2)}</span>
      </div>
    );
  }

  return (
    <div
      className={`relative shrink-0 overflow-hidden border shadow-sm ${spec.className} ${
        isBollywood ? "border-rose-500/35 bg-zinc-900" : "border-zinc-700/80 bg-zinc-900"
      }`}
    >
      <Image
        src={src}
        alt={decorative ? "" : `${title} poster`}
        width={spec.width}
        height={spec.height}
        unoptimized
        priority={priority}
        loading={priority ? undefined : "lazy"}
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
