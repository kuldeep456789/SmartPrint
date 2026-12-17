"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { ShopkeeperShell } from "@/components/layout/ShopkeeperShell";
import { Alert, Badge, Button, Card } from "@/components/ui/primitives";
import { ApiClientError } from "@/lib/api-client";
import { shopkeeperApi, type ShopkeeperOrderDetail } from "@/lib/shopkeeper-api";
import { formatCurrency } from "@/lib/utils";

export default function ShopkeeperOrderDetailPage() {
  const params = useParams<{ orderId: string }>();
  const router = useRouter();
  const orderId = params.orderId;

  const [order, setOrder] = useState<ShopkeeperOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const detail = await shopkeeperApi.getOrderDetail(orderId);
      setOrder(detail);
    } catch (err) {
      if (err instanceof ApiClientError && err.statusCode === 401) {
        router.replace("/shopkeeper/login");
        return;
      }
      setError(err instanceof Error ? err.message : "Failed to load order.");
    } finally {
      setLoading(false);
    }
  }, [orderId, router]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAcknowledge = async () => {
    setActing(true);
    setError(null);
    setMessage(null);
    try {
      await shopkeeperApi.acknowledgeOrder(orderId);
      setMessage("Order acknowledged.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not acknowledge order.");
    } finally {
      setActing(false);
    }
  };

  const handleCancel = async () => {
    setActing(true);
    setError(null);
    setMessage(null);
    try {
      await shopkeeperApi.cancelOrder(orderId, cancelReason || undefined);
      setMessage("Order cancelled.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel order.");
    } finally {
      setActing(false);
    }
  };

  return (
    <ShopkeeperShell title={`Order ${order?.orderCode ?? orderId}`}>
      <div>
        <Link
          href="/shopkeeper/orders"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#155EEF] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Orders
        </Link>
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      {loading ? (
        <Card className="py-10 text-center text-sm text-slate-500">Loading order details...</Card>
      ) : order ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card padding="md" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#0F172A]">Order Summary</h2>
              <Badge tone={order.status === "PAID" ? "success" : order.status === "CANCELLED" ? "danger" : "info"}>
                {order.status}
              </Badge>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Document</dt>
                <dd className="font-semibold text-[#0F172A]">{order.document.fileName}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Pages × Copies</dt>
                <dd className="font-medium text-[#0F172A]">
                  {order.document.pageCount ?? "?"} × {order.copies}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Settings</dt>
                <dd className="font-medium text-[#0F172A]">
                  {order.printOptions.paperSize} • {order.printOptions.colorMode} •{" "}
                  {order.printOptions.duplex ? "Duplex" : "Single-sided"}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Payment Method</dt>
                <dd className="font-medium text-[#0F172A]">{order.paymentMethod}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2">
                <dt className="font-bold text-[#0F172A]">Amount (v{order.pricingVersion})</dt>
                <dd className="font-bold text-[#155EEF] tabular-nums">
                  {formatCurrency(order.amountPaise / 100)}
                </dd>
              </div>
            </dl>
          </Card>

          <Card padding="md" className="space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">Allowed Actions</h2>
            {order.paymentMethod === "ONLINE" && order.status === "AWAITING_PAYMENT" ? (
              <Alert tone="warning" title="Online Payment Pending Webhook">
                Shopkeepers cannot manually mark an online order as paid. Payment confirmation must arrive via verified webhook.
              </Alert>
            ) : null}

            <div className="space-y-2.5">
              <Button
                variant="primary"
                fullWidth
                disabled={
                  acting ||
                  order.status === "CANCELLED" ||
                  order.status === "EXPIRED" ||
                  (order.paymentMethod === "ONLINE" && order.status === "AWAITING_PAYMENT")
                }
                onClick={handleAcknowledge}
              >
                <CheckCircle2 className="h-4 w-4" />
                {order.paymentMethod === "COUNTER" && order.status === "PAYMENT_PENDING"
                  ? "Authorize Counter Payment & Acknowledge"
                  : "Acknowledge Order"}
              </Button>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Optional cancellation reason"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <Button
                  variant="danger"
                  fullWidth
                  disabled={acting || order.status === "CANCELLED" || order.status === "EXPIRED"}
                  onClick={handleCancel}
                >
                  <XCircle className="h-4 w-4" />
                  Cancel Order
                </Button>
              </div>
            </div>
          </Card>

          <Card padding="md" className="md:col-span-2 space-y-3">
            <h2 className="text-sm font-semibold text-[#0F172A]">Order Event History</h2>
            <ul className="space-y-2 text-xs">
              {order.timeline.map((ev, i) => (
                <li
                  key={`${ev.status}-${i}`}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                >
                  <div>
                    <span className="font-bold text-[#0F172A]">{ev.status}</span>
                    {ev.note ? <span className="ml-2 text-slate-600">— {ev.note}</span> : null}
                  </div>
                  <span className="text-slate-500">
                    {new Date(ev.createdAt).toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      ) : null}
    </ShopkeeperShell>
  );
}
