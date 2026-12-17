import { PrintJobStatus } from "@prisma/client";

const ALLOWED_TRANSITIONS: Record<PrintJobStatus, PrintJobStatus[]> = {
  [PrintJobStatus.QUEUED]: [PrintJobStatus.LEASED, PrintJobStatus.CANCELLED],
  [PrintJobStatus.LEASED]: [
    PrintJobStatus.DOWNLOADING,
    PrintJobStatus.SENT_TO_PRINTER,
    PrintJobStatus.RETRY_WAIT,
    PrintJobStatus.FAILED,
    PrintJobStatus.CANCELLED,
    PrintJobStatus.QUEUED,
  ],
  [PrintJobStatus.DOWNLOADING]: [
    PrintJobStatus.SENT_TO_PRINTER,
    PrintJobStatus.RETRY_WAIT,
    PrintJobStatus.FAILED,
    PrintJobStatus.CANCELLED,
    PrintJobStatus.QUEUED,
  ],
  [PrintJobStatus.SENT_TO_PRINTER]: [
    PrintJobStatus.COMPLETED,
    PrintJobStatus.FAILED,
  ],
  [PrintJobStatus.RETRY_WAIT]: [
    PrintJobStatus.QUEUED,
    PrintJobStatus.FAILED,
    PrintJobStatus.CANCELLED,
  ],
  [PrintJobStatus.COMPLETED]: [],
  [PrintJobStatus.FAILED]: [],
  [PrintJobStatus.CANCELLED]: [],
};

export function canTransitionPrintJob(
  from: PrintJobStatus,
  to: PrintJobStatus,
  spoolerSubmitted = false
): boolean {
  // Never blindly re-queue or retry a job that has already reached the physical spooler
  if (
    spoolerSubmitted &&
    (to === PrintJobStatus.QUEUED || to === PrintJobStatus.RETRY_WAIT)
  ) {
    return false;
  }
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function computeRetryDelayMs(attemptCount: number): number {
  const baseMs = 10_000 * Math.pow(2, Math.max(0, attemptCount - 1));
  const cappedMs = Math.min(baseMs, 120_000);
  const jitterMs = Math.floor(Math.random() * 3_000);
  return cappedMs + jitterMs;
}
