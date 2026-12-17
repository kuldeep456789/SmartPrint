export type ShopStatus = "ACTIVE" | "INACTIVE" | "BUSY" | "OFFLINE";

export type PaperSize = "A4" | "A3";

export type ColorMode = "BW" | "COLOR";

export type PaymentMethod = "ONLINE" | "COUNTER";

export type PrinterStatus = "ONLINE" | "OFFLINE" | "BUSY";

export type PrintJobStatus =
  | "QUEUED"
  | "LEASED"
  | "DOWNLOADING"
  | "SENT_TO_PRINTER"
  | "COMPLETED"
  | "RETRY_WAIT"
  | "FAILED"
  | "CANCELLED";
