"use client";

import React, { useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Copy,
  Layers,
  MapPin,
  Palette,
  Printer,
  ScanLine,
  Star,
} from "lucide-react";
import { PageShell } from "@/components/layout/PageShell";
import { FlowStepper } from "@/components/layout/FlowStepper";
import { ShopPricingTable } from "@/components/shop/ShopPricingTable";
import { ShopStatusBadge } from "@/components/shop/ShopStatusBadge";
import { Alert, Button, Card } from "@/components/ui/primitives";
import { useCustomerStore } from "@/stores/customer-store";
import type { Shop } from "@/types/shop";

interface ShopLandingViewProps {
  shop: Shop;
}

export function ShopLandingView({ shop }: ShopLandingViewProps) {
  const router = useRouter();
  const selectShop = useCustomerStore((s) => s.selectShop);

  useEffect(() => {
    selectShop(shop);
  }, [shop, selectShop]);

  const isOffline = shop.status === "OFFLINE";

  const handleStartPrint = () => {
    if (isOffline) return;
    selectShop(shop);
    router.push("/upload");
  };

  const serviceTiles = [
    {
      label: "Print",
      enabled: shop.services.bw,
      icon: Printer,
    },
    {
      label: "Xerox",
      enabled: Boolean(shop.services.xerox),
      icon: Copy,
    },
    {
      label: "Color",
      enabled: shop.services.color,
      icon: Palette,
    },
    {
      label: "Duplex",
      enabled: shop.services.duplex,
      icon: Layers,
    },
    {
      label: "Scan",
      enabled: Boolean(shop.services.scan),
      icon: ScanLine,
    },
  ];

  return (
    <PageShell
      showBrandHeader
      backHref="/"
      backLabel="Back to demo directory"
      stickyFooter={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          disabled={isOffline}
          onClick={handleStartPrint}
        >
          <Printer className="h-5 w-5" />
          {isOffline ? "Shop Currently Offline" : "Print Document"}
        </Button>
      }
    >
      <FlowStepper currentStep={1} />

      <div className="space-y-4">
        {/* Shop Identity Card */}
        <Card padding="none" className="overflow-hidden">
          <div className="relative h-36 sm:h-44 w-full bg-slate-200">
            <Image
              src={shop.bannerImageUrl}
              alt={`${shop.name} storefront`}
              fill
              priority
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/45 via-transparent to-transparent" />
          </div>

          <div className="relative px-4 pb-5 pt-9 text-center">
            <div className="absolute -top-8 left-1/2 -translate-x-1/2 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-[#155EEF] text-white shadow-sm">
              <Printer className="h-7 w-7" />
            </div>

            <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
              {shop.name}
            </h1>

            <div className="mt-2 flex justify-center">
              <ShopStatusBadge status={shop.status} />
            </div>

            <p className="mt-2.5 flex items-center justify-center gap-1.5 text-sm text-slate-600">
              <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
              <span>
                {shop.addressLine}, {shop.city}, {shop.state}
              </span>
            </p>

            <p className="mt-1 flex items-center justify-center gap-1 text-sm font-medium text-[#0F172A]">
              <Star className="h-4 w-4 fill-[#F97316] text-[#F97316]" />
              <span>{shop.rating.toFixed(1)}</span>
              <span className="font-normal text-slate-500">
                ({shop.completedOrdersLabel})
              </span>
            </p>
          </div>
        </Card>

        {isOffline ? (
          <Alert tone="warning" title="Shop is temporarily offline">
            This demonstration shop is set to <strong>OFFLINE</strong>. Try{" "}
            <button
              type="button"
              onClick={() => router.push("/s/rahul-xerox")}
              className="font-semibold underline text-[#155EEF]"
            >
              Rahul Xerox &amp; Printing
            </button>{" "}
            to test an active print flow.
          </Alert>
        ) : null}

        {/* Available Services */}
        <Card padding="sm">
          <div className="mb-2.5 flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Shop Capabilities
            </h2>
            <span className="text-xs text-slate-500">
              Sizes: {shop.services.paperSizes.join(", ")}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {serviceTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <div
                  key={tile.label}
                  className={`flex flex-col items-center justify-center rounded-xl border px-1.5 py-2.5 text-center ${
                    tile.enabled
                      ? "border-slate-200 bg-[#F8FAFC] text-[#0F172A]"
                      : "border-dashed border-slate-200 bg-slate-50/50 text-slate-400 opacity-60"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 mb-1 ${
                      tile.enabled ? "text-[#155EEF]" : "text-slate-400"
                    }`}
                  />
                  <span className="text-[11px] font-medium leading-tight">
                    {tile.label}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Pricing Table */}
        <ShopPricingTable shop={shop} />

        <p className="text-center text-xs text-slate-500 px-2">
          Phase 1 Prototype: No customer app installation needed. Mock shop data
          shown for demonstration.
        </p>
      </div>
    </PageShell>
  );
}
