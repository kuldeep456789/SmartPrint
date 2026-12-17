"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils";

interface PageShellProps {
  title?: string;
  backHref?: string;
  backLabel?: string;
  showBrandHeader?: boolean;
  rightSlot?: React.ReactNode;
  stickyFooter?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function PageShell({
  title,
  backHref,
  backLabel = "Go back",
  showBrandHeader = false,
  rightSlot,
  stickyFooter,
  children,
  className,
}: PageShellProps) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center">
      {/* Top navigation bar */}
      <header className="sticky top-0 z-30 w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {backHref ? (
              <Link
                href={backHref}
                aria-label={backLabel}
                className="inline-flex h-10 w-10 -ml-2 items-center justify-center rounded-xl text-[#0F172A] hover:bg-slate-100 transition-colors"
              >
                <ArrowLeft className="h-5 w-5" />
              </Link>
            ) : null}

            {showBrandHeader ? (
              <Link href="/" className="flex items-center gap-2">
                <Image
                  src="/logo/smartprint-logo.svg"
                  alt="SmartPrint logo"
                  width={28}
                  height={28}
                  className="h-7 w-7"
                />
                <span className="text-lg font-bold tracking-tight text-[#0F172A]">
                  Smart<span className="text-[#F97316]">Print</span>
                </span>
              </Link>
            ) : title ? (
              <h1 className="truncate text-base sm:text-lg font-semibold text-[#0F172A]">
                {title}
              </h1>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {rightSlot}
            <span
              title="Phase 1 Frontend Prototype using mock data"
              className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800"
            >
              <FlaskConical className="h-3 w-3 text-[#F97316]" />
              Demo
            </span>
          </div>
        </div>
      </header>

      {/* Main content container */}
      <main
        className={cn(
          "w-full max-w-xl flex-1 px-4 pt-4 pb-8",
          Boolean(stickyFooter) && "pb-28",
          className
        )}
      >
        {children}
      </main>

      {/* Sticky mobile-friendly CTA footer */}
      {stickyFooter ? (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-xs">
          <div className="mx-auto max-w-xl px-4 py-3">{stickyFooter}</div>
        </div>
      ) : null}
    </div>
  );
}
