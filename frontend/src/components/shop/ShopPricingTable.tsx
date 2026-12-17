import React from "react";
import { Card } from "@/components/ui/primitives";
import { formatCurrency } from "@/lib/utils";
import type { Shop } from "@/types/shop";

interface ShopPricingTableProps {
  shop: Shop;
}

interface RateRow {
  label: string;
  available: boolean;
  price: number;
}

export function ShopPricingTable({ shop }: ShopPricingTableProps) {
  const hasA4 = shop.services.paperSizes.includes("A4");
  const hasA3 = shop.services.paperSizes.includes("A3");

  const rows: RateRow[] = [
    {
      label: "A4 Black & White",
      available: hasA4 && shop.services.bw,
      price: shop.pricing.A4.BW,
    },
    {
      label: "A4 Color",
      available: hasA4 && shop.services.color,
      price: shop.pricing.A4.COLOR,
    },
    {
      label: "A3 Black & White",
      available: hasA3 && shop.services.bw,
      price: shop.pricing.A3.BW,
    },
    {
      label: "A3 Color",
      available: hasA3 && shop.services.color,
      price: shop.pricing.A3.COLOR,
    },
  ];

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
        <h2 className="text-sm font-semibold text-[#0F172A]">
          Printing Rates <span className="font-normal text-slate-500">(per page)</span>
        </h2>
        <span className="text-xs font-medium text-slate-500">Mock Rates</span>
      </div>

      <dl className="divide-y divide-slate-100">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between px-4 py-3 text-sm"
          >
            <dt className={row.available ? "text-slate-700 font-medium" : "text-slate-400"}>
              {row.label}
            </dt>
            <dd
              className={
                row.available
                  ? "font-semibold text-[#0F172A] tabular-nums"
                  : "text-xs font-medium text-slate-400"
              }
            >
              {row.available ? formatCurrency(row.price) : "Unavailable"}
            </dd>
          </div>
        ))}
      </dl>

      <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-500">
        {shop.services.duplex
          ? "Double-sided (duplex) printing is supported at this shop."
          : "Single-sided printing only at this shop."}
      </div>
    </Card>
  );
}
