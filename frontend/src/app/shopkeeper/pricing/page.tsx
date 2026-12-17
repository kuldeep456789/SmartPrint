"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { ShopkeeperShell } from "@/components/layout/ShopkeeperShell";
import { Alert, Badge, Button, Card } from "@/components/ui/primitives";
import { ApiClientError } from "@/lib/api-client";
import { shopkeeperApi } from "@/lib/shopkeeper-api";
import type { ColorMode, PaperSize } from "@/types/shop";

const RATE_MATRIX: Array<{ paperSize: PaperSize; colorMode: ColorMode; label: string }> = [
  { paperSize: "A4", colorMode: "BW", label: "A4 Black & White" },
  { paperSize: "A4", colorMode: "COLOR", label: "A4 Color" },
  { paperSize: "A3", colorMode: "BW", label: "A3 Black & White" },
  { paperSize: "A3", colorMode: "COLOR", label: "A3 Color" },
];

export default function ShopPricingEditorPage() {
  const router = useRouter();
  const [version, setVersion] = useState(1);
  const [maxCopies, setMaxCopies] = useState(100);
  const [paiseMap, setPaiseMap] = useState<Record<string, number>>({
    "A4:BW": 200,
    "A4:COLOR": 1000,
    "A3:BW": 500,
    "A3:COLOR": 2000,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    shopkeeperApi
      .getPricing()
      .then((data) => {
        setVersion(data.pricingVersion);
        setMaxCopies(data.maxCopies);
        const next: Record<string, number> = { ...paiseMap };
        for (const r of data.rates) {
          next[`${r.paperSize}:${r.colorMode}`] = r.pricePerPagePaise;
        }
        setPaiseMap(next);
      })
      .catch((err) => {
        if (err instanceof ApiClientError && err.statusCode === 401) {
          router.replace("/shopkeeper/login");
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load pricing.");
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const rates = RATE_MATRIX.map((item) => ({
        paperSize: item.paperSize,
        colorMode: item.colorMode,
        pricePerPagePaise: Math.max(0, Math.round(paiseMap[`${item.paperSize}:${item.colorMode}`] ?? 0)),
      }));
      const updated = await shopkeeperApi.updatePricing({ maxCopies, rates });
      setVersion(updated.pricingVersion);
      setMessage(`Pricing updated to version v${updated.pricingVersion}. Existing orders keep their original quote snapshot.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save pricing.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ShopkeeperShell
      title="Pricing & Copy Limits"
      subtitle="Configure rates in integer paise. Every update creates a new pricing version to protect existing quotes."
    >
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      {loading ? (
        <Card className="py-10 text-center text-sm text-slate-500">Loading pricing...</Card>
      ) : (
        <Card padding="lg" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0F172A]">Per-Page Rates</h2>
            <Badge tone="info">Version v{version}</Badge>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {RATE_MATRIX.map((item) => {
                const key = `${item.paperSize}:${item.colorMode}`;
                const paise = paiseMap[key] ?? 0;
                return (
                  <div key={key} className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor={key} className="text-xs font-semibold text-[#0F172A]">
                        {item.label}
                      </label>
                      <span className="text-xs font-bold text-[#155EEF]">
                        ₹{(paise / 100).toFixed(2)}
                      </span>
                    </div>
                    <input
                      id={key}
                      type="number"
                      min={0}
                      max={100000}
                      step={50}
                      value={paise}
                      onChange={(e) =>
                        setPaiseMap((prev) => ({
                          ...prev,
                          [key]: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                    <p className="text-[11px] text-slate-500">Entered in paise (200 = ₹2.00)</p>
                  </div>
                );
              })}
            </div>

            <div className="space-y-1 max-w-xs">
              <label htmlFor="max-copies" className="text-xs font-semibold text-slate-700">
                Maximum Copies Per Order (1–500)
              </label>
              <input
                id="max-copies"
                type="number"
                min={1}
                max={500}
                value={maxCopies}
                onChange={(e) => setMaxCopies(Number(e.target.value) || 100)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Versioned Pricing
            </Button>
          </form>
        </Card>
      )}
    </ShopkeeperShell>
  );
}
