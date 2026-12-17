"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  ClipboardList,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Printer,
  QrCode,
  Settings,
} from "lucide-react";
import { isBackendApiEnabled } from "@/lib/api-client";
import { shopkeeperApi } from "@/lib/shopkeeper-api";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/shopkeeper", label: "Dashboard", icon: LayoutDashboard },
  { href: "/shopkeeper/orders", label: "Orders", icon: ClipboardList },
  { href: "/shopkeeper/pricing", label: "Pricing", icon: IndianRupee },
  { href: "/shopkeeper/printer", label: "Printer", icon: Printer },
  { href: "/shopkeeper/qr", label: "Shop QR", icon: QrCode },
  { href: "/shopkeeper/settings", label: "Settings", icon: Settings },
];

interface ShopkeeperShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function ShopkeeperShell({
  title,
  subtitle,
  children,
}: ShopkeeperShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const backendEnabled = isBackendApiEnabled();

  const handleLogout = async () => {
    await shopkeeperApi.logout();
    router.push("/shopkeeper/login");
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Link href="/shopkeeper" className="flex items-center gap-2">
              <Image
                src="/logo/smartprint-logo.svg"
                alt="SmartPrint logo"
                width={28}
                height={28}
                className="h-7 w-7"
              />
              <span className="text-base font-bold tracking-tight text-[#0F172A]">
                Smart<span className="text-[#F97316]">Print</span>
              </span>
            </Link>
            <span className="hidden sm:inline-block rounded-full bg-[#EFF4FF] px-2.5 py-0.5 text-xs font-semibold text-[#155EEF]">
              Shopkeeper
            </span>
            {!backendEnabled ? (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                Demo Mode
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="text-xs font-medium text-slate-600 hover:text-[#155EEF]"
            >
              Customer View
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Horizontal Navigation */}
        <nav
          aria-label="Shopkeeper portal navigation"
          className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-2"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/shopkeeper"
                ? pathname === "/shopkeeper"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? "bg-[#155EEF] text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 space-y-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A]">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
          ) : null}
        </div>
        {children}
      </main>
    </div>
  );
}
