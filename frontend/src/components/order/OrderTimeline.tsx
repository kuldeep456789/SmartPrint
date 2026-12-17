import React from "react";
import { AlertTriangle, Check, Printer } from "lucide-react";
import { cn } from "@/lib/utils";
import type { OrderTimelineStep } from "@/types/order";

interface OrderTimelineProps {
  steps: OrderTimelineStep[];
}

export function OrderTimeline({ steps }: OrderTimelineProps) {
  return (
    <ol className="space-y-4" aria-label="Mock order progress timeline">
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        return (
          <li key={step.key} className="relative flex gap-3.5">
            {!isLast ? (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute left-[13px] top-7 h-[calc(100%-6px)] w-0.5",
                  step.state === "completed" ? "bg-emerald-500" : "bg-slate-200"
                )}
              />
            ) : null}

            <div className="relative z-10 mt-0.5 shrink-0">
              {step.state === "completed" ? (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <Check className="h-4 w-4" />
                </span>
              ) : step.state === "current" ? (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#155EEF] text-white ring-4 ring-[#EFF4FF]">
                  <Printer className="h-3.5 w-3.5" />
                </span>
              ) : step.state === "error" ? (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-white ring-4 ring-red-50">
                  <AlertTriangle className="h-3.5 w-3.5" />
                </span>
              ) : (
                <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-slate-300 bg-white" />
              )}
            </div>

            <div className="min-w-0 flex-1 pb-1">
              <div className="flex items-center justify-between gap-2">
                <p
                  className={cn(
                    "text-sm font-semibold",
                    step.state === "error"
                      ? "text-red-700"
                      : step.state === "upcoming"
                        ? "text-slate-400"
                        : "text-[#0F172A]"
                  )}
                >
                  {step.label}
                </p>
                {step.timestampLabel ? (
                  <span className="text-xs text-slate-500 shrink-0">
                    {step.timestampLabel}
                  </span>
                ) : null}
              </div>
              <p
                className={cn(
                  "mt-0.5 text-xs",
                  step.state === "upcoming" ? "text-slate-400" : "text-slate-600"
                )}
              >
                {step.description}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
