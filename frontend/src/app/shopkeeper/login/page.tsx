"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Mail, User } from "lucide-react";
import { Alert, Button, Card } from "@/components/ui/primitives";
import { isBackendApiEnabled } from "@/lib/api-client";
import { shopkeeperApi } from "@/lib/shopkeeper-api";
import { cn } from "@/lib/utils";

export default function ShopkeeperAuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("rahul@smartprint.example");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const backendEnabled = isBackendApiEnabled();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      if (mode === "register") {
        await shopkeeperApi.register({ email, password, fullName });
      } else {
        await shopkeeperApi.login({ email, password });
      }

      const shop = await shopkeeperApi.getCurrentShop();
      router.push(shop ? "/shopkeeper" : "/shopkeeper/setup");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Authentication failed. Please check your details."
      );
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex items-center gap-2">
            <Image
              src="/logo/smartprint-logo.svg"
              alt="SmartPrint logo"
              width={36}
              height={36}
              className="h-9 w-9"
            />
            <span className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Smart<span className="text-[#F97316]">Print</span>
            </span>
          </Link>
          <h1 className="text-xl font-bold text-[#0F172A]">
            Shopkeeper Portal
          </h1>
          <p className="text-sm text-slate-600">
            Manage your shop profile, single printer setup, pricing, QR code, and orders.
          </p>
        </div>

        {!backendEnabled ? (
          <Alert tone="info" title="Demo Mode Active">
            Backend API URL is not configured; signing in uses local shopkeeper demo state.
          </Alert>
        ) : null}

        <Card padding="lg" className="space-y-5">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={cn(
                "rounded-lg py-2 text-sm font-semibold transition-colors",
                mode === "login"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-slate-600 hover:text-[#0F172A]"
              )}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={cn(
                "rounded-lg py-2 text-sm font-semibold transition-colors",
                mode === "register"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-slate-600 hover:text-[#0F172A]"
              )}
            >
              Create Account
            </button>
          </div>

          {error ? (
            <Alert tone="danger" title="Authentication Error">
              {error}
            </Alert>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="sk-fullname"
                  className="block text-sm font-semibold text-[#0F172A]"
                >
                  Full Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    id="sk-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Rahul Kumar"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#155EEF] focus:outline-none"
                  />
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label
                htmlFor="sk-email"
                className="block text-sm font-semibold text-[#0F172A]"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="sk-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@shop.example"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#155EEF] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="sk-password"
                className="block text-sm font-semibold text-[#0F172A]"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="sk-password"
                  type="password"
                  required
                  minLength={mode === "register" ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "register" ? "Minimum 8 characters" : "Enter password"}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#155EEF] focus:outline-none"
                />
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {mode === "register" ? "Creating Account..." : "Signing In..."}
                </>
              ) : mode === "register" ? (
                "Register & Continue Setup"
              ) : (
                "Sign In to Dashboard"
              )}
            </Button>
          </form>
        </Card>

        <p className="text-center text-xs text-slate-500">
          <Link href="/" className="font-medium text-[#155EEF] hover:underline">
            Back to Customer QR Launcher
          </Link>
        </p>
      </div>
    </div>
  );
}
