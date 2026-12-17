import React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { id: 1, label: "Shop" },
  { id: 2, label: "Upload" },
  { id: 3, label: "Options" },
  { id: 4, label: "Pay" },
  { id: 5, label: "Track" },
] as const;

interface FlowStepperProps {
  currentStep: 1 | 2 | 3 | 4 | 5;
}

export function FlowStepper({ currentStep }: FlowStepperProps) {
  return (
    <nav aria-label="Order progress" className="mb-4">
      <ol className="flex items-center justify-between gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
        {STEPS.map((step, index) => {
          const isCompleted = step.id < currentStep;
          const isCurrent = step.id === currentStep;
          return (
            <React.Fragment key={step.id}>
              <li className="flex items-center gap-1.5">
                <span
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold transition-colors",
                    isCompleted && "bg-emerald-600 text-white",
                    isCurrent && "bg-[#155EEF] text-white",
                    !isCompleted && !isCurrent && "bg-slate-100 text-slate-500"
                  )}
                >
                  {isCompleted ? <Check className="h-3 w-3" /> : step.id}
                </span>
                <span
                  className={cn(
                    "text-xs font-medium",
                    isCurrent ? "text-[#0F172A] font-semibold" : "text-slate-500",
                    "hidden xs:inline sm:inline"
                  )}
                >
                  {step.label}
                </span>
              </li>
              {index < STEPS.length - 1 ? (
                <li aria-hidden="true" className="h-px flex-1 bg-slate-200" />
              ) : null}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
