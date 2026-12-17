import React from "react";
import { cn } from "@/lib/utils";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: "none" | "sm" | "md" | "lg";
}

export function Card({
  className,
  padding = "md",
  children,
  ...props
}: CardProps) {
  const paddingClasses = {
    none: "",
    sm: "p-3.5",
    md: "p-4 sm:p-5",
    lg: "p-5 sm:p-6",
  };

  return (
    <div
      className={cn(
        "rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]",
        paddingClasses[padding],
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
type ButtonSize = "md" | "lg" | "sm";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

export function Button({
  variant = "primary",
  size = "lg",
  fullWidth = false,
  className,
  children,
  ...props
}: ButtonProps) {
  const variantClasses: Record<ButtonVariant, string> = {
    primary:
      "bg-[#155EEF] text-white hover:bg-[#1049C6] active:bg-[#0D3CA8] shadow-xs disabled:bg-slate-200 disabled:text-slate-400",
    secondary:
      "bg-[#0F172A] text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400",
    outline:
      "border border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50 active:bg-slate-100 disabled:opacity-50",
    ghost:
      "bg-transparent text-slate-700 hover:bg-slate-100 active:bg-slate-200 disabled:opacity-50",
    danger:
      "bg-red-600 text-white hover:bg-red-700 disabled:bg-red-200 disabled:text-red-400",
  };

  const sizeClasses: Record<ButtonSize, string> = {
    sm: "min-h-[38px] px-3.5 text-sm rounded-xl",
    md: "min-h-[44px] px-4 text-sm font-semibold rounded-xl",
    lg: "min-h-[48px] px-5 text-base font-semibold rounded-xl",
  };

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 font-medium transition-colors disabled:cursor-not-allowed",
        variantClasses[variant],
        sizeClasses[size],
        fullWidth && "w-full",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

type BadgeTone = "success" | "info" | "warning" | "danger" | "neutral";

interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

export function Badge({ tone = "neutral", children, className }: BadgeProps) {
  const toneClasses: Record<BadgeTone, string> = {
    success: "bg-emerald-50 text-emerald-700 border-emerald-200",
    info: "bg-[#EFF4FF] text-[#155EEF] border-blue-200",
    warning: "bg-amber-50 text-amber-800 border-amber-200",
    danger: "bg-red-50 text-red-700 border-red-200",
    neutral: "bg-slate-100 text-slate-700 border-slate-200",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
        toneClasses[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

interface AlertProps {
  tone?: "info" | "warning" | "danger" | "success";
  title?: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}

export function Alert({
  tone = "info",
  title,
  children,
  icon,
  className,
}: AlertProps) {
  const toneClasses = {
    info: "border-blue-200 bg-[#EFF4FF] text-[#0F172A]",
    warning: "border-amber-200 bg-amber-50 text-amber-950",
    danger: "border-red-200 bg-red-50 text-red-950",
    success: "border-emerald-200 bg-emerald-50 text-emerald-950",
  };

  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-xl border px-3.5 py-3 text-sm",
        toneClasses[tone],
        className
      )}
    >
      {icon ? <div className="mt-0.5 shrink-0">{icon}</div> : null}
      <div className="min-w-0 flex-1 space-y-0.5">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className="text-sm leading-relaxed opacity-90">{children}</div>
      </div>
    </div>
  );
}
