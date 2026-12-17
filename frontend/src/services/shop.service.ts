import { MOCK_SHOPS } from "@/mocks/shops";
import type { Shop } from "@/types/shop";

export function getShopBySlug(slug: string): Shop | null {
  const normalized = slug.trim().toLowerCase();
  return MOCK_SHOPS.find((shop) => shop.slug.toLowerCase() === normalized) ?? null;
}

export function listDemoShops(): Shop[] {
  return MOCK_SHOPS;
}
