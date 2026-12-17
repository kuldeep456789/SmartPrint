import React from "react";
import { ShopNotFound } from "@/components/shop/ShopNotFound";
import { ShopLandingView } from "@/features/customer/ShopLandingView";
import { apiClient, isBackendApiEnabled } from "@/lib/api-client";
import { getShopBySlug } from "@/services/shop.service";

interface ShopPageProps {
  params: Promise<{ slug: string }>;
}

export default async function ShopPage({ params }: ShopPageProps) {
  const { slug } = await params;

  const shop = isBackendApiEnabled()
    ? await apiClient.fetchShopWithPricing(slug)
    : getShopBySlug(slug);

  if (!shop) {
    return <ShopNotFound slug={slug} />;
  }

  return <ShopLandingView shop={shop} />;
}
