import React from "react";
import { CheckCircle2, Clock, WifiOff } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import type { ShopStatus } from "@/types/shop";

interface ShopStatusBadgeProps {
  status: ShopStatus;
}

export function ShopStatusBadge({ status }: ShopStatusBadgeProps) {
  if (status === "ACTIVE") {
    return (
      <Badge tone="success">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Online — Ready to Print
      </Badge>
    );
  }
  if (status === "BUSY") {
    return (
      <Badge tone="warning">
        <Clock className="h-3.5 w-3.5" />
        Busy — Queue Active
      </Badge>
    );
  }
  return (
    <Badge tone="danger">
      <WifiOff className="h-3.5 w-3.5" />
      Offline — Currently Closed
    </Badge>
  );
}
