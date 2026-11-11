"use client";

import type { SearchTelemetrySnapshot } from "@repo/shared";
import { ModalDialog } from "./ModalDialog";

interface TelemetryModalProps {
  isOpen: boolean;
  onClose: () => void;
  telemetry: SearchTelemetrySnapshot;
  totalCatalogCount: number;
  onResetTelemetry: () => void;
}

export function TelemetryModal({
  isOpen,
  onClose,
  telemetry,
  totalCatalogCount,
  onResetTelemetry,
}: TelemetryModalProps) {
  const savedRequests =
    telemetry.debouncedSkips +
    telemetry.exactCacheHits +
    telemetry.prefixCacheHits;

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      title="Search Cache & Latency Telemetry"
    >
      <div className="space-y-4 text-sm text-slate-300">
        <p className="text-xs text-slate-400">
          Live metrics from the client-side TypeScript LRU cache, exhaustive
          prefix refinement, and 180ms debouncer over{" "}
          <strong className="text-slate-200">
            {totalCatalogCount.toLocaleString()}
          </strong>{" "}
          catalog records.
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          {[
            {
              label: "Redundant Calls Cut",
              value: `${telemetry.apiCallReductionPct}%`,
            },
            {
              label: "Last Query Latency",
              value:
                telemetry.lastLatencyMs !== null
                  ? `${telemetry.lastLatencyMs}ms`
                  : "—",
            },
            {
              label: "REST Calls Fired",
              value: telemetry.networkRequests,
            },
            {
              label: "Calls Avoided",
              value: savedRequests,
            },
            {
              label: "Exact LRU Hits",
              value: telemetry.exactCacheHits,
            },
            {
              label: "Prefix Cache Hits",
              value: telemetry.prefixCacheHits,
            },
            {
              label: "Debounced Skips",
              value: telemetry.debouncedSkips,
            },
            {
              label: "LRU Capacity Used",
              value: `${telemetry.cacheSize} / ${telemetry.cacheCapacity}`,
            },
          ].map((metric) => (
            <div
              key={metric.label}
              className="rounded-xl border border-slate-800 bg-slate-900/80 p-3"
            >
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                {metric.label}
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-slate-50">
                {metric.value}
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onResetTelemetry}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
          >
            Clear LRU Cache & Metrics
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
