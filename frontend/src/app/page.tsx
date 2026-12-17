import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  FileUp,
  IndianRupee,
  Printer,
  QrCode,
  SlidersHorizontal,
  Store,
} from "lucide-react";
import { PageShell } from "@/components/layout/PageShell";
import { ShopStatusBadge } from "@/components/shop/ShopStatusBadge";
import { Alert, Badge, Button, Card } from "@/components/ui/primitives";
import { listDemoShops } from "@/services/shop.service";
import { MOCK_ORDERS } from "@/mocks/orders";

export default function HomePage() {
  const shops = listDemoShops();

  const steps = [
    { icon: QrCode, title: "Scan QR", desc: "Open shop page" },
    { icon: FileUp, title: "Upload PDF", desc: "Local preview" },
    { icon: SlidersHorizontal, title: "Options", desc: "BW/Color, A4/A3" },
    { icon: IndianRupee, title: "Mock Pay", desc: "Online or counter" },
    { icon: CheckCircle2, title: "Track", desc: "Collect prints" },
  ];

  return (
    <PageShell showBrandHeader>
      <div className="space-y-5">
        <Card padding="lg" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Badge tone="info">Phase 1 Customer Frontend</Badge>
            <span className="text-xs font-medium text-slate-500">
              Mock Data Only
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A]">
            QR Self-Service Printing Prototype
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            Select a mock shop QR below to experience the full 6-screen
            customer workflow: Shop Landing, Local PDF Validation &amp; Preview,
            Print Options, Checkout, Mock Payment Result, and Order Tracking.
          </p>

          <div className="grid grid-cols-5 gap-1.5 pt-2">
            {steps.map((step, idx) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="flex flex-col items-center rounded-xl border border-slate-200 bg-[#F8FAFC] p-2 text-center"
                >
                  <span className="mb-1 text-[10px] font-bold text-[#155EEF]">
                    0{idx + 1}
                  </span>
                  <Icon className="h-4 w-4 text-[#0F172A] mb-1" />
                  <span className="text-[11px] font-semibold text-[#0F172A] leading-tight">
                    {step.title}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Demo Shops (QR Entry Points) */}
        <section className="space-y-2.5" aria-labelledby="demo-shops-heading">
          <div className="flex items-center justify-between px-1">
            <h2
              id="demo-shops-heading"
              className="text-sm font-semibold text-[#0F172A]"
            >
              Simulate Scanning a Shop QR Code
            </h2>
            <span className="text-xs text-slate-500">/s/[slug]</span>
          </div>

          <div className="space-y-2.5">
            {shops.map((shop) => (
              <Card key={shop.id} padding="sm" className="hover:border-blue-300 transition-colors">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-[#0F172A]">
                        {shop.name}
                      </h3>
                      <ShopStatusBadge status={shop.status} />
                    </div>
                    <p className="text-xs text-slate-500">
                      {shop.addressLine}, {shop.city} • Sizes:{" "}
                      {shop.services.paperSizes.join(", ")} •{" "}
                      {shop.services.color ? "Color & BW" : "BW Only"} •{" "}
                      {shop.services.duplex ? "Duplex" : "Single-sided"}
                    </p>
                  </div>
                  <Link href={`/s/${shop.slug}`} className="shrink-0">
                    <Button size="sm" variant={shop.status === "ACTIVE" ? "primary" : "outline"}>
                      Open
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}

            <Card padding="sm" className="border-dashed bg-slate-50/70">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Store className="h-4 w-4 text-slate-500 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-[#0F172A]">
                      Test Unknown Shop Slug
                    </p>
                    <p className="text-xs text-slate-500">
                      Verify the not-found state at /s/unknown-shop
                    </p>
                  </div>
                </div>
                <Link href="/s/unknown-shop">
                  <Button size="sm" variant="outline">
                    Test
                  </Button>
                </Link>
              </div>
            </Card>
          </div>
        </section>

        {/* Demo Orders */}
        <section className="space-y-2.5" aria-labelledby="demo-orders-heading">
          <div className="flex items-center justify-between px-1">
            <h2
              id="demo-orders-heading"
              className="text-sm font-semibold text-[#0F172A]"
            >
              Pre-Seeded Mock Order Tracking
            </h2>
            <span className="text-xs text-slate-500">/order/[orderId]</span>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            {MOCK_ORDERS.map((order) => (
              <Link
                key={order.orderId}
                href={`/order/${order.orderId}`}
                className="block rounded-xl border border-slate-200 bg-white p-3 hover:border-[#155EEF] transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#155EEF]">
                    {order.orderId}
                  </span>
                  <Printer className="h-3.5 w-3.5 text-slate-400" />
                </div>
                <p className="mt-1 truncate text-xs font-medium text-[#0F172A]">
                  {order.documentName}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {order.status.replaceAll("_", " ")}
                </p>
              </Link>
            ))}
          </div>
        </section>

        <Alert tone="info" title="No server or real payment in Phase 1">
          Uploaded PDFs stay strictly in your browser memory for local page
          counting and canvas preview. No files are transmitted over any network.
        </Alert>

        <Card padding="sm" className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#0F172A]">
              Shopkeeper Portal (Phase 3)
            </p>
            <p className="text-xs text-slate-500">
              Manage shop profile, pricing, single printer setup, QR &amp; orders
            </p>
          </div>
          <Link href="/shopkeeper/login">
            <Button size="sm" variant="secondary">
              Open Portal
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </Card>
      </div>
    </PageShell>
  );
}
