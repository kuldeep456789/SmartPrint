import React from "react";
import { OrderTrackingView } from "@/features/orders/OrderTrackingView";

interface OrderPageProps {
  params: Promise<{ orderId: string }>;
}

export default async function OrderPage({ params }: OrderPageProps) {
  const { orderId } = await params;
  return <OrderTrackingView orderId={orderId} />;
}
