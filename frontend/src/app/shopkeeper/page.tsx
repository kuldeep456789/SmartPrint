"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ClipboardList,
  ExternalLink,
  IndianRupee,
  Printer,
  QrCode,
  Store,
} from "lucide-react";
import { ShopkeeperShell } from "@/components/layout/ShopkeeperShell";
import { Alert, Badge, Button, Card } from "@/components/ui/primitives";
import { ApiClientError } from "@/lib/api-client";
import {
  shopkeeperApi,
  type ShopkeeperOrderSummary,
  type ShopkeeperShopProfile,
} from "@/lib/shopkeeper-api";
import { formatCurrency } from "@/lib/utils";

export default function ShopkeeperDashboardPage() {
  const router = useRouter();
  const [shop, setShop] = useState<ShopkeeperShopProfile | null>(null);
  const [orders, setOrders] = useState<ShopkeeperOrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const current = await shopkeeperApi.getCurrentShop();
        if (!active) return;
        if (!current) {
          router.replace("/shopkeeper/setup");
          return;
        }
        setShop(current);
        const recent = await shopkeeperApi.listOrders();
        if (active) setOrders(recent.slice(0, 5));
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiClientError && err.statusCode === 401) {
          router.replace("/shopkeeper/login");
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load dashboard.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [router]);

  const toggleStatus = async () => {
    if (!shop || toggling) return;
    setToggling(true);
    const next = shop.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      await shopkeeperApi.updateShopStatus(next);
      setShop({ ...shop, status: next });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update shop status.");
    } finally {
      setToggling(false);
    }
  };

  if (loading) {
    return (
      <ShopkeeperShell title="Shop Dashboard">
        <Card className="py-12 text-center">
          <p className="text-sm text-slate-500">Loading your shop dashboard...</p>
        </Card>
      </ShopkeeperShell>
    );
  }

  if (!shop) return null;

  return (
    <ShopkeeperShell
      title={shop.name}
      subtitle={`${shop.addressLine}, ${shop.city}, ${shop.state}`}
    >
      {error ? <Alert tone="danger">{error}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        {/* Availability Card */}
        <Card padding="md" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Shop Availability
            </span>
            <Store className="h-4 w-4 text-[#155EEF]" />
          </div>
          <div>
            <Badge tone={shop.status === "ACTIVE" ? "success" : "danger"}>
              {shop.status}
            </Badge>
            <p className="mt-1.5 text-xs text-slate-600">
              {shop.status === "ACTIVE"
                ? "Accepting customer QR uploads & orders."
                : "Inactive shops block new customer orders."}
            </p>
          </div>
          <Button
            size="sm"
            variant={shop.status === "ACTIVE" ? "outline" : "primary"}
            fullWidth
            disabled={toggling}
            onClick={toggleStatus}
          >
            {shop.status === "ACTIVE" ? "Set INACTIVE" : "Set ACTIVE"}
          </Button>
        </Card>

        {/* Single Printer Card */}
        <Card padding="md" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Registered Printer
            </span>
            <Printer className="h-4 w-4 text-[#155EEF]" />
          </div>
          {shop.printer ? (
            <div>
              <p className="text-sm font-bold text-[#0F172A]">{shop.printer.name}</p>
              <p className="text-xs text-slate-500">
                {shop.printer.setupStatus} • {shop.printer.capabilities.paperSizes.join(", ")}
              </p>
            </div>
          ) : (
            <p className="text-xs text-amber-700">No printer configured yet.</p>
          )}
          <Link href="/shopkeeper/printer" className="block">
            <Button size="sm" variant="outline" fullWidth>
              Configure Printer
            </Button>
          </Link>
        </Card>

        {/* Permanent QR Card */}
        <Card padding="md" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Customer QR Link
            </span>
            <QrCode className="h-4 w-4 text-[#F97316]" />
          </div>
          <p className="truncate text-xs font-semibold text-[#155EEF]">
            /s/{shop.slug}
          </p>
          <div className="flex gap-2">
            <Link href="/shopkeeper/qr" className="flex-1">
              <Button size="sm" variant="primary" fullWidth>
                View QR
              </Button>
            </Link>
            <Link href={`/s/${shop.slug}`}>
              <Button size="sm" variant="outline" aria-label="Open public shop page">
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </Card>
      </div>

      {/* Quick Actions */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/shopkeeper/pricing">
          <Card padding="sm" className="flex items-center justify-between hover:border-[#155EEF] transition-colors">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF4FF] text-[#155EEF]">
                <IndianRupee className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">Pricing &amp; Copy Limits</p>
                <p className="text-xs text-slate-500">Max {shop.maxCopies} copies per order</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </Card>
        </Link>
        <Link href="/shopkeeper/orders">
          <Card padding="sm" className="flex items-center justify-between hover:border-[#155EEF] transition-colors">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-[#F97316]">
                <ClipboardList className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">Manage Shop Orders</p>
                <p className="text-xs text-slate-500">Acknowledge or cancel shop orders</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </Card>
        </Link>
      </div>

      {/* Recent Orders */}
      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
          <h2 className="text-sm font-semibold text-[#0F172A]">Recent Orders</h2>
          <Link href="/shopkeeper/orders" className="text-xs font-semibold text-[#155EEF] hover:underline">
            View All
          </Link>
        </div>

        {orders.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-slate-500">
            No customer orders have arrived for this shop yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {orders.map((order) => (
              <Link
                key={order.orderId}
                href={`/shopkeeper/orders/${order.orderCode}`}
                className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#0F172A]">{order.orderCode}</span>
                    <Badge tone={order.status === "PAID" ? "success" : "info"}>
                      {order.status}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-slate-500">
                    {order.documentName} • {order.pageCount ?? "?"}p × {order.copies} • {order.paymentMethod}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold text-[#155EEF] tabular-nums">
                  {formatCurrency(order.amountPaise / 100)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </ShopkeeperShell>
  );
}
