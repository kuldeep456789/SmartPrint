-- Phase 3 Additive Migration: Shopkeeper Auth, Ownership, Single Printer Constraint & Audit Logs

-- CreateEnum
CREATE TYPE "PrinterSetupStatus" AS ENUM ('PENDING_SETUP', 'CONFIGURED');

-- CreateEnum
CREATE TYPE "ShopkeeperAccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateTable
CREATE TABLE "shopkeeper_users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "account_status" "ShopkeeperAccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shopkeeper_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shopkeeper_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "refresh_token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shopkeeper_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "shop_id" TEXT NOT NULL,
    "actor_type" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- AlterTable shops
ALTER TABLE "shops" RENAME COLUMN "addressLine" TO "address_line";
ALTER TABLE "shops" ADD COLUMN "owner_user_id" TEXT;
ALTER TABLE "shops" ADD COLUMN "contact_phone" TEXT;
ALTER TABLE "shops" ADD COLUMN "max_copies" INTEGER NOT NULL DEFAULT 100;

-- AlterTable shop_pricing (versioned pricing integrity)
ALTER TABLE "shop_pricing" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
DROP INDEX "shop_pricing_shop_id_paper_size_color_mode_active_key";
CREATE UNIQUE INDEX "shop_pricing_shop_id_paper_size_color_mode_version_key" ON "shop_pricing"("shop_id", "paper_size", "color_mode", "version");

-- AlterTable printers (enforce 1 printer per shop at DB level)
ALTER TABLE "printers" ADD COLUMN "model_name" TEXT;
ALTER TABLE "printers" ADD COLUMN "setup_status" "PrinterSetupStatus" NOT NULL DEFAULT 'PENDING_SETUP';
ALTER TABLE "printers" ADD COLUMN "last_reported_status" "PrinterStatus";
ALTER TABLE "printers" ADD COLUMN "last_seen_at" TIMESTAMP(3);
CREATE UNIQUE INDEX "printers_shop_id_key" ON "printers"("shop_id");

-- AlterTable print_orders & order_status_events
ALTER TABLE "print_orders" ADD COLUMN "acknowledged_at" TIMESTAMP(3);
ALTER TABLE "print_orders" ADD COLUMN "cancelled_at" TIMESTAMP(3);
ALTER TABLE "print_orders" ADD COLUMN "cancel_reason" TEXT;
ALTER TABLE "order_status_events" ADD COLUMN "actor_type" TEXT;
ALTER TABLE "order_status_events" ADD COLUMN "actor_id" TEXT;

-- CreateIndex & ForeignKeys
CREATE UNIQUE INDEX "shopkeeper_users_email_key" ON "shopkeeper_users"("email");
CREATE UNIQUE INDEX "shopkeeper_sessions_refresh_token_hash_key" ON "shopkeeper_sessions"("refresh_token_hash");
CREATE INDEX "shopkeeper_sessions_user_id_idx" ON "shopkeeper_sessions"("user_id");
CREATE INDEX "shopkeeper_sessions_expires_at_idx" ON "shopkeeper_sessions"("expires_at");
CREATE UNIQUE INDEX "shops_owner_user_id_key" ON "shops"("owner_user_id");
CREATE INDEX "audit_logs_shop_id_created_at_idx" ON "audit_logs"("shop_id", "created_at");

ALTER TABLE "shopkeeper_sessions" ADD CONSTRAINT "shopkeeper_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "shopkeeper_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "shops" ADD CONSTRAINT "shops_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "shopkeeper_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
