import type { PrintOptionsContract } from "@smartprint/contracts";

export type PrintOptions = PrintOptionsContract;

export interface PriceEstimate {
  unitPricePerPage: number;
  pageCount: number;
  copies: number;
  duplex: boolean;
  estimatedTotal: number;
  currency: "INR";
  isEstimate: true;
  billingNote: string;
}
