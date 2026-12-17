"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, Download, ExternalLink } from "lucide-react";
import { ShopkeeperShell } from "@/components/layout/ShopkeeperShell";
import { Alert, Button, Card } from "@/components/ui/primitives";
import { ApiClientError } from "@/lib/api-client";
import { shopkeeperApi, type ShopkeeperQrData } from "@/lib/shopkeeper-api";

export default function ShopQrPage() {
  const router = useRouter();
  const [qr, setQr] = useState<ShopkeeperQrData | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    shopkeeperApi
      .getQr()
      .then(setQr)
      .catch((err) => {
        if (err instanceof ApiClientError && err.statusCode === 401) {
          router.replace("/shopkeeper/login");
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load QR code.");
      });
  }, [router]);

  const handleCopy = async () => {
    if (!qr) return;
    try {
      await navigator.clipboard.writeText(qr.shopUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadSvg = () => {
    if (!qr) return;
    const blob = new Blob([qr.svgMarkup], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `smartprint-qr-${qr.slug}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = () => {
    if (!qr?.pngDataUrl) return;
    const a = document.createElement("a");
    a.href = qr.pngDataUrl;
    a.download = `smartprint-qr-${qr.slug}.png`;
    a.click();
  };

  return (
    <ShopkeeperShell
      title="Permanent Shop QR Code"
      subtitle="Encodes only your public customer shop URL. Never contains secrets or printer credentials."
    >
      {error ? <Alert tone="danger">{error}</Alert> : null}

      {!qr ? (
        <Card className="py-10 text-center text-sm text-slate-500">Generating QR preview...</Card>
      ) : (
        <Card padding="lg" className="max-w-lg mx-auto text-center space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">{qr.shopName}</h2>
            <p className="text-xs text-slate-500">Scan to Print with SmartPrint</p>
          </div>

          <div
            className="mx-auto inline-block rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            dangerouslySetInnerHTML={{ __html: qr.svgMarkup }}
          />

          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2.5">
            <code className="truncate text-xs font-semibold text-[#155EEF]">
              {qr.shopUrl}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy public shop URL"
              className="shrink-0 rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:text-[#155EEF]"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <Button variant="primary" onClick={handleDownloadSvg}>
              <Download className="h-4 w-4" />
              Download SVG
            </Button>
            {qr.pngDataUrl ? (
              <Button variant="outline" onClick={handleDownloadPng}>
                <Download className="h-4 w-4" />
                Download PNG
              </Button>
            ) : (
              <Link href={`/s/${qr.slug}`}>
                <Button variant="outline" fullWidth>
                  <ExternalLink className="h-4 w-4" />
                  Open Customer Page
                </Button>
              </Link>
            )}
          </div>

          {qr.pngDataUrl ? (
            <Link href={`/s/${qr.slug}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#155EEF] hover:underline">
              <ExternalLink className="h-3.5 w-3.5" />
              Preview Customer Page (/s/{qr.slug})
            </Link>
          ) : null}
        </Card>
      )}
    </ShopkeeperShell>
  );
}
