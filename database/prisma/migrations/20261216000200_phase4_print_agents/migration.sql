-- Phase 4 Additive Migration: Print Agents, Print Jobs, Leases & Append-Only Job Events

CREATE TYPE "AgentStatus" AS ENUM ('ACTIVE', 'REVOKED');

CREATE TYPE "PrintJobStatus" AS ENUM (
    'QUEUED',
    'LEASED',
    'DOWNLOADING',
    'SENT_TO_PRINTER',
    'COMPLETED',
    'RETRY_WAIT',
    'FAILED',
    'CANCELLED'
);

CREATE TABLE "print_agent_enrollments" (
    "id" TEXT NOT NULL,
    "shop_id" TEXT NOT NULL,
    "printer_id" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "created_by_user_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "redeemed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "print_agent_enrollments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "print_agents" (
    "id" TEXT NOT NULL,
    "shop_id" TEXT NOT NULL,
    "printer_id" TEXT NOT NULL,
    "credential_hash" TEXT NOT NULL,
    "status" "AgentStatus" NOT NULL DEFAULT 'ACTIVE',
    "agent_version" TEXT NOT NULL,
    "os_info" TEXT,
    "selected_printer_queue" TEXT,
    "last_error_code" TEXT,
    "last_seen_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "print_agents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "print_jobs" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "shop_id" TEXT NOT NULL,
    "printer_id" TEXT NOT NULL,
    "status" "PrintJobStatus" NOT NULL DEFAULT 'QUEUED',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "available_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lease_owner_agent_id" TEXT,
    "lease_attempt_id" TEXT,
    "lease_expires_at" TIMESTAMP(3),
    "spooler_submitted" BOOLEAN NOT NULL DEFAULT false,
    "last_error_code" TEXT,
    "last_error_message" TEXT,
    "completed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "print_jobs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "print_job_events" (
    "id" TEXT NOT NULL,
    "print_job_id" TEXT NOT NULL,
    "status" "PrintJobStatus" NOT NULL,
    "attempt_id" TEXT,
    "actor_type" TEXT NOT NULL,
    "actor_id" TEXT,
    "error_code" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "print_job_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "print_agent_enrollments_code_hash_key" ON "print_agent_enrollments"("code_hash");
CREATE INDEX "print_agent_enrollments_shop_id_expires_at_idx" ON "print_agent_enrollments"("shop_id", "expires_at");

CREATE UNIQUE INDEX "print_agents_credential_hash_key" ON "print_agents"("credential_hash");
CREATE INDEX "print_agents_shop_id_status_idx" ON "print_agents"("shop_id", "status");

CREATE UNIQUE INDEX "print_jobs_order_id_key" ON "print_jobs"("order_id");
CREATE INDEX "print_jobs_shop_id_printer_id_status_available_at_idx" ON "print_jobs"("shop_id", "printer_id", "status", "available_at");
CREATE INDEX "print_jobs_status_lease_expires_at_idx" ON "print_jobs"("status", "lease_expires_at");

CREATE INDEX "print_job_events_print_job_id_created_at_idx" ON "print_job_events"("print_job_id", "created_at");

ALTER TABLE "print_agent_enrollments" ADD CONSTRAINT "print_agent_enrollments_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "print_agent_enrollments" ADD CONSTRAINT "print_agent_enrollments_printer_id_fkey" FOREIGN KEY ("printer_id") REFERENCES "printers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "print_agents" ADD CONSTRAINT "print_agents_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "print_agents" ADD CONSTRAINT "print_agents_printer_id_fkey" FOREIGN KEY ("printer_id") REFERENCES "printers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "print_jobs" ADD CONSTRAINT "print_jobs_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "print_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "print_jobs" ADD CONSTRAINT "print_jobs_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "print_jobs" ADD CONSTRAINT "print_jobs_printer_id_fkey" FOREIGN KEY ("printer_id") REFERENCES "printers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "print_jobs" ADD CONSTRAINT "print_jobs_lease_owner_agent_id_fkey" FOREIGN KEY ("lease_owner_agent_id") REFERENCES "print_agents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "print_job_events" ADD CONSTRAINT "print_job_events_print_job_id_fkey" FOREIGN KEY ("print_job_id") REFERENCES "print_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "print_job_events" ADD CONSTRAINT "print_job_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "print_agents"("id") ON DELETE SET NULL ON UPDATE CASCADE;
