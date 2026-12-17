"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { ShopkeeperShell } from "@/components/layout/ShopkeeperShell";
import { Alert, Badge, Card } from "@/components/ui/primitives";
import { ApiClientError } from "@/lib/api-client";
import { shopkeeperApi, type ShopkeeperOrderSummary } from "@/lib/shopkeeper-api";
import { formatCurrency } from "@/lib/utils";

export default function ShopkeeperOrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<ShopkeeperOrderSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    shopkeeperApi
      .listOrders(statusFilter || undefined)
      .then(setOrders)
      .catch((err) => {
        if (err instanceof ApiClientError && err.statusCode === 401) {
          router.replace("/shopkeeper/login");
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load shop orders.");
      })
      .finally(() => setLoading(false));
  }, [router, statusFilter]);

  return (
    <ShopkeeperShell
      title="Shop Orders"
      subtitle="Showing only orders placed at your shop."
    >
      {error ? <Alert tone="danger">{error}</Alert> : null}

      <div className="flex flex-wrap gap-2">
        {[
          { value: "", label: "All" },
          { value: "PAID", label: "Paid" },
          { value: "PAYMENT_PENDING", label: "Counter Pending" },
          { value: "AWAITING_PAYMENT", label: "Awaiting Online" },
          { value: "CANCELLED", label: "Cancelled" },
        ].map((filter) => (
          <button
            key={filter.label}
            type="button"
            onClick={() => setStatusFilter(filter.value)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
              statusFilter === filter.value
                ? "border-[#155EEF] bg-[#155EEF] text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <Card padding="none" className="overflow-hidden">
        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">Loading orders...</div>
        ) : orders.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">No matching orders found.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {orders.map((order) => (
              <Link
                key={order.orderId}
                href={`/shopkeeper/orders/${order.orderCode}`}
                className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-slate-50 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#0F172A]">{order.orderCode}</span>
                    <Badge
                      tone={
                        order.status === "PAID"
                          ? "success"
                          : order.status === "CANCELLED"
                            ? "danger"
                            : "info"
                      }
                    >
                      {order.status}
                    </Badge>
                    {order.acknowledgedAt ? (
                      <Badge tone="success">Acknowledged</Badge>
                    ) : null}
                  </div>
                  <p className="truncate text-xs text-slate-500">
                    {order.documentName} • {order.pageCount ?? "?"} pages × {order.copies} •{" "}
                    {order.printOptions.paperSize} •{" "}
                    {order.printOptions.colorMode} • {order.paymentMethod}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-bold text-[#155EEF] tabular-nums">
                    {formatCurrency(order.amountPaise / 100)}
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </ShopkeeperShell>
  );
}
