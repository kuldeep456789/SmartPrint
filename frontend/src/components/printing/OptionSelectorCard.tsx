import React from "react";
import { CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface OptionSelectorCardProps {
  selected: boolean;
  disabled?: boolean;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  onClick: () => void;
}

export function OptionSelectorCard({
  selected,
  disabled = false,
  title,
  subtitle,
  icon,
  onClick,
}: OptionSelectorCardProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "relative flex min-h-[56px] w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left transition-all",
        selected && !disabled
          ? "border-[#155EEF] bg-[#EFF4FF] text-[#0F172A] ring-1 ring-[#155EEF]"
          : "border-slate-200 bg-white text-[#0F172A] hover:border-slate-300",
        disabled &&
          "cursor-not-allowed border-dashed border-slate-200 bg-slate-50 text-slate-400 opacity-70"
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {icon ? <div className="shrink-0">{icon}</div> : null}
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-tight">{title}</p>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          ) : null}
        </div>
      </div>

      {selected && !disabled ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#155EEF]" />
      ) : null}
    </button>
  );
}
