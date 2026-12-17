"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Printer,
  QrCode,
  Store,
} from "lucide-react";
import { ShopkeeperShell } from "@/components/layout/ShopkeeperShell";
import { Alert, Button, Card } from "@/components/ui/primitives";
import { shopkeeperApi, type ShopkeeperQrData } from "@/lib/shopkeeper-api";
import type { PaperSize } from "@/types/shop";

export default function ShopSetupWizardPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Step 1: Shop Profile
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [contactPhone, setContactPhone] = useState("");

  // Step 2: Single Printer & Capabilities
  const [printerName, setPrinterName] = useState("Main Shop Printer");
  const [modelName, setModelName] = useState("");
  const [bw, setBw] = useState(true);
  const [color, setColor] = useState(true);
  const [duplex, setDuplex] = useState(true);
  const [paperSizes, setPaperSizes] = useState<PaperSize[]>(["A4"]);

  // Step 3: Integer Paise Pricing
  const [maxCopies, setMaxCopies] = useState(100);
  const [a4BwRupees, setA4BwRupees] = useState("2.00");
  const [a4ColorRupees, setA4ColorRupees] = useState("10.00");
  const [a3BwRupees, setA3BwRupees] = useState("5.00");
  const [a3ColorRupees, setA3ColorRupees] = useState("20.00");

  // Step 4: QR Preview
  const [qrData, setQrData] = useState<ShopkeeperQrData | null>(null);

  const toggleSize = (size: PaperSize) => {
    setPaperSizes((prev) => {
      if (prev.includes(size)) {
        return prev.length > 1 ? prev.filter((s) => s !== size) : prev;
      }
      return [...prev, size];
    });
  };

  const handleCreateShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await shopkeeperApi.createShop({
        name,
        slug: slug.trim().toLowerCase(),
        addressLine,
        city,
        state: stateName,
        contactPhone: contactPhone || undefined,
      });
      setStep(2);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not create shop.");
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrinter = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await shopkeeperApi.upsertPrinter({
        name: printerName,
        modelName: modelName || undefined,
        capabilities: {
          bw,
          color,
          duplex,
          xerox: true,
          scan: false,
          paperSizes,
        },
      });
      setStep(3);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save printer.");
    } finally {
      setSaving(false);
    }
  };

  const handleSavePricingAndFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const toPaise = (val: string) => Math.max(0, Math.round(Number(val || 0) * 100));
      const rates: Array<{ paperSize: PaperSize; colorMode: "BW" | "COLOR"; pricePerPagePaise: number }> = [];

      if (paperSizes.includes("A4") && bw) {
        rates.push({ paperSize: "A4", colorMode: "BW", pricePerPagePaise: toPaise(a4BwRupees) });
      }
      if (paperSizes.includes("A4") && color) {
        rates.push({ paperSize: "A4", colorMode: "COLOR", pricePerPagePaise: toPaise(a4ColorRupees) });
      }
      if (paperSizes.includes("A3") && bw) {
        rates.push({ paperSize: "A3", colorMode: "BW", pricePerPagePaise: toPaise(a3BwRupees) });
      }
      if (paperSizes.includes("A3") && color) {
        rates.push({ paperSize: "A3", colorMode: "COLOR", pricePerPagePaise: toPaise(a3ColorRupees) });
      }

      await shopkeeperApi.updatePricing({ maxCopies, rates });
      await shopkeeperApi.updateShopStatus("ACTIVE");
      const qr = await shopkeeperApi.getQr();
      setQrData(qr);
      setStep(4);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save pricing.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ShopkeeperShell
      title="Shop Setup Wizard"
      subtitle="Complete onboarding in 4 steps: Profile → Printer → Pricing → Permanent QR."
    >
      <div className="grid grid-cols-4 gap-2">
        {[
          { id: 1, label: "1. Profile" },
          { id: 2, label: "2. Printer" },
          { id: 3, label: "3. Pricing" },
          { id: 4, label: "4. Shop QR" },
        ].map((item) => (
          <div
            key={item.id}
            className={`rounded-xl border px-3 py-2 text-center text-xs font-semibold ${
              step === item.id
                ? "border-[#155EEF] bg-[#EFF4FF] text-[#155EEF]"
                : step > item.id
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-white text-slate-500"
            }`}
          >
            {item.label}
          </div>
        ))}
      </div>

      {error ? (
        <Alert tone="danger" title="Setup Error">
          {error}
        </Alert>
      ) : null}

      {step === 1 ? (
        <Card padding="lg">
          <form onSubmit={handleCreateShop} className="space-y-4">
            <div className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
              <Store className="h-5 w-5 text-[#155EEF]" />
              Shop Profile
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Shop Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!slug) {
                      setSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, "-")
                          .replace(/^-|-$/g, "")
                      );
                    }
                  }}
                  placeholder="Rahul Xerox & Printing"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Public QR Slug</label>
                <input
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase())}
                  placeholder="rahul-xerox"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold text-slate-700">Address Line</label>
                <input
                  required
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder="Main Market"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">City</label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ranchi"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">State</label>
                <input
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="Jharkhand"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold text-slate-700">
                  Contact Phone (Optional)
                </label>
                <input
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save Profile &amp; Continue
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card padding="lg">
          <form onSubmit={handleSavePrinter} className="space-y-4">
            <div className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
              <Printer className="h-5 w-5 text-[#155EEF]" />
              Configure Single Printer (Max 1 in V1)
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Printer Display Name</label>
                <input
                  required
                  value={printerName}
                  onChange={(e) => setPrinterName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Model Name</label>
                <input
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  placeholder="Canon imageRUNNER 2625i"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Supported Capabilities</p>
              <div className="flex flex-wrap gap-3 text-sm">
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={bw} onChange={(e) => setBw(e.target.checked)} />
                  Black &amp; White
                </label>
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={color} onChange={(e) => setColor(e.target.checked)} />
                  Color
                </label>
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={duplex} onChange={(e) => setDuplex(e.target.checked)} />
                  Double-sided (Duplex)
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={paperSizes.includes("A4")}
                    onChange={() => toggleSize("A4")}
                  />
                  A4 Paper
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={paperSizes.includes("A3")}
                    onChange={() => toggleSize("A3")}
                  />
                  A3 Paper
                </label>
              </div>
            </div>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save Printer &amp; Continue
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        </Card>
      ) : null}

      {step === 3 ? (
        <Card padding="lg">
          <form onSubmit={handleSavePricingAndFinish} className="space-y-4">
            <h2 className="text-base font-bold text-[#0F172A]">
              Configure Pricing (Stored as Integer Paise)
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {paperSizes.includes("A4") && bw ? (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">A4 B&amp;W (₹/page)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={a4BwRupees}
                    onChange={(e) => setA4BwRupees(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              ) : null}
              {paperSizes.includes("A4") && color ? (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">A4 Color (₹/page)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={a4ColorRupees}
                    onChange={(e) => setA4ColorRupees(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              ) : null}
              {paperSizes.includes("A3") && bw ? (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">A3 B&amp;W (₹/page)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={a3BwRupees}
                    onChange={(e) => setA3BwRupees(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              ) : null}
              {paperSizes.includes("A3") && color ? (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">A3 Color (₹/page)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={a3ColorRupees}
                    onChange={(e) => setA3ColorRupees(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              ) : null}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Max Copies Per Order</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={maxCopies}
                  onChange={(e) => setMaxCopies(Number(e.target.value) || 100)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Activate Shop &amp; Generate QR
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        </Card>
      ) : null}

      {step === 4 && qrData ? (
        <Card padding="lg" className="text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-[#0F172A]">
            {qrData.shopName} is Live!
          </h2>
          <p className="text-sm text-slate-600">
            Permanent customer QR code encodes only your public shop URL:
            <br />
            <code className="text-xs font-semibold text-[#155EEF]">{qrData.shopUrl}</code>
          </p>
          <div
            className="mx-auto inline-block rounded-2xl border border-slate-200 bg-white p-4"
            dangerouslySetInnerHTML={{ __html: qrData.svgMarkup }}
          />
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button variant="primary" onClick={() => router.push("/shopkeeper")}>
              Open Shop Dashboard
            </Button>
            <Link href={`/s/${qrData.slug}`}>
              <Button variant="outline">
                <QrCode className="h-4 w-4" />
                Test Customer Shop Page
              </Button>
            </Link>
          </div>
        </Card>
      ) : null}
    </ShopkeeperShell>
  );
}
