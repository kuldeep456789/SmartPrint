"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { ShopkeeperShell } from "@/components/layout/ShopkeeperShell";
import { Alert, Button, Card } from "@/components/ui/primitives";
import { ApiClientError } from "@/lib/api-client";
import { shopkeeperApi } from "@/lib/shopkeeper-api";

export default function ShopSettingsPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [counterCodeHint, setCounterCodeHint] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE" | "BUSY">("ACTIVE");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    shopkeeperApi
      .getCurrentShop()
      .then((shop) => {
        if (!shop) {
          router.replace("/shopkeeper/setup");
          return;
        }
        setName(shop.name);
        setSlug(shop.slug);
        setAddressLine(shop.addressLine);
        setCity(shop.city);
        setStateName(shop.state);
        setContactPhone(shop.contactPhone ?? "");
        setCounterCodeHint(shop.counterCodeHint);
        setStatus(shop.status);
      })
      .catch((err) => {
        if (err instanceof ApiClientError && err.statusCode === 401) {
          router.replace("/shopkeeper/login");
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load shop profile.");
      })
      .finally(() => setLoading(false));
  }, [router]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await shopkeeperApi.updateShop({
        name,
        slug,
        addressLine,
        city,
        state: stateName,
        contactPhone,
        counterCodeHint,
      });
      await shopkeeperApi.updateShopStatus(status);
      setMessage("Shop profile and availability saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ShopkeeperShell
      title="Shop Profile & Availability"
      subtitle="Update your storefront identity, QR slug, and whether the shop accepts new orders."
    >
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      {loading ? (
        <Card className="py-10 text-center text-sm text-slate-500">Loading settings...</Card>
      ) : (
        <Card padding="lg">
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Shop Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Public QR Slug</label>
                <input
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase())}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold text-slate-700">Address Line</label>
                <input
                  required
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">City</label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">State</label>
                <input
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Contact Phone</label>
                <input
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Pickup Counter Hint</label>
                <input
                  value={counterCodeHint}
                  onChange={(e) => setCounterCodeHint(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold text-slate-700">Availability Status</label>
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as "ACTIVE" | "INACTIVE" | "BUSY")
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="ACTIVE">ACTIVE — Accepting Customer Orders</option>
                  <option value="BUSY">BUSY — Queue Active</option>
                  <option value="INACTIVE">INACTIVE — Reject New Orders</option>
                </select>
              </div>
            </div>

            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Changes
            </Button>
          </form>
        </Card>
      )}
    </ShopkeeperShell>
  );
}
