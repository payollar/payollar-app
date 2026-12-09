-- Payollar Flex. Additive only. Existing invoices, bookings, and Paystack routes are unchanged.

CREATE TYPE "FlexPaymentMethod" AS ENUM ('FULL', 'FLEX', 'CAPITAL');
CREATE TYPE "FlexClientCategory" AS ENUM ('NEW', 'VERIFIED', 'TRUSTED', 'PREMIUM', 'ENTERPRISE');
CREATE TYPE "FlexFrequency" AS ENUM ('WEEKLY', 'BIWEEKLY', 'MONTHLY', 'MILESTONE', 'CUSTOM');
CREATE TYPE "FlexPlanStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'PENDING_DEPOSIT', 'ACTIVE', 'PARTIALLY_PAID', 'OVERDUE', 'SUSPENDED', 'COMPLETED', 'CANCELLED', 'DISPUTED');
CREATE TYPE "FlexDeliveryStatus" AS ENUM ('AWAITING_FUNDING', 'SCHEDULED', 'ACTIVE', 'PARTIALLY_PAUSED', 'PAUSED', 'COMPLETED', 'CANCELLED');
CREATE TYPE "FlexInstallmentStatus" AS ENUM ('SCHEDULED', 'DUE', 'PROCESSING', 'PARTIALLY_PAID', 'PAID', 'FAILED', 'OVERDUE', 'CANCELLED');
CREATE TYPE "FlexFundingStatus" AS ENUM ('UNFUNDED', 'PARTIALLY_FUNDED', 'FULLY_FUNDED', 'REFUNDED');
CREATE TYPE "FlexMilestoneStatus" AS ENUM ('AWAITING_FUNDING', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED');
CREATE TYPE "FlexApprovalStatus" AS ENUM ('PENDING', 'ACCEPTED', 'NEGOTIATING', 'DECLINED');
CREATE TYPE "FlexPaymentKind" AS ENUM ('DEPOSIT', 'INSTALLMENT', 'PARTIAL', 'SETTLEMENT', 'REFUND');
CREATE TYPE "FlexPaymentStatus" AS ENUM ('PENDING', 'VERIFIED', 'FAILED');
CREATE TYPE "FlexAllocationBucket" AS ENUM ('BOOKING', 'PLATFORM_FEE', 'PROCESSING_FEE', 'ADMIN_FEE', 'TAX');
CREATE TYPE "FlexLedgerEntryType" AS ENUM ('PAYMENT_RECEIVED', 'ALLOCATION', 'FEE', 'REVERSAL', 'ADJUSTMENT');
CREATE TYPE "FlexPartnerScope" AS ENUM ('ACCOUNT', 'LISTING', 'PACKAGE', 'RATE_CARD');

CREATE TABLE "FlexPolicy" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL DEFAULT 'default',
    "currency" TEXT NOT NULL DEFAULT 'GHS',
    "adminFeeBps" INTEGER NOT NULL DEFAULT 0,
    "newClientDepositBps" INTEGER NOT NULL DEFAULT 5000,
    "verifiedClientDepositBps" INTEGER NOT NULL DEFAULT 4000,
    "trustedClientDepositBps" INTEGER NOT NULL DEFAULT 3000,
    "premiumClientDepositBps" INTEGER NOT NULL DEFAULT 2000,
    "enterpriseClientDepositBps" INTEGER,
    "mediaDefaults" JSONB NOT NULL,
    "allowedFrequencies" "FlexFrequency"[] NOT NULL,
    "maxDurationDays" INTEGER NOT NULL DEFAULT 180,
    "reminderDays" INTEGER[] NOT NULL DEFAULT ARRAY[7, 3, 1, 0]::INTEGER[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FlexPolicy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FlexPartnerSettings" (
    "id" TEXT NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "scope" "FlexPartnerScope" NOT NULL DEFAULT 'ACCOUNT',
    "agencyId" TEXT,
    "creatorId" TEXT,
    "listingId" TEXT,
    "packageId" TEXT,
    "rateCardId" TEXT,
    "acceptsFlex" BOOLEAN NOT NULL DEFAULT false,
    "minDepositBps" INTEGER,
    "minBookingPesewas" INTEGER,
    "maxDurationDays" INTEGER,
    "upfrontBps" INTEGER,
    "allowedFrequencies" "FlexFrequency"[] NOT NULL,
    "cancellationNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FlexPartnerSettings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FlexPaymentPlan" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "policyId" TEXT,
    "paymentMethod" "FlexPaymentMethod" NOT NULL DEFAULT 'FLEX',
    "status" "FlexPlanStatus" NOT NULL DEFAULT 'DRAFT',
    "deliveryStatus" "FlexDeliveryStatus" NOT NULL DEFAULT 'AWAITING_FUNDING',
    "clientCategory" "FlexClientCategory" NOT NULL DEFAULT 'NEW',
    "frequency" "FlexFrequency" NOT NULL DEFAULT 'WEEKLY',
    "currency" TEXT NOT NULL DEFAULT 'GHS',
    "adminFeeBps" INTEGER NOT NULL DEFAULT 0,
    "platformFeeBps" INTEGER NOT NULL DEFAULT 1000,
    "processingFeeBps" INTEGER NOT NULL DEFAULT 195,
    "agreedPesewas" INTEGER NOT NULL DEFAULT 0,
    "depositPesewas" INTEGER NOT NULL DEFAULT 0,
    "platformFeePesewas" INTEGER NOT NULL DEFAULT 0,
    "processingFeePesewas" INTEGER NOT NULL DEFAULT 0,
    "adminFeePesewas" INTEGER NOT NULL DEFAULT 0,
    "paidPesewas" INTEGER NOT NULL DEFAULT 0,
    "outstandingPesewas" INTEGER NOT NULL DEFAULT 0,
    "startsOn" TIMESTAMP(3),
    "endsOn" TIMESTAMP(3),
    "finalSettlementOn" TIMESTAMP(3),
    "termsSnapshot" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FlexPaymentPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FlexPlanBooking" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "mediaBookingId" TEXT,
    "rateCardBookingItemId" TEXT,
    "agencyId" TEXT,
    "creatorId" TEXT,
    "mediaType" TEXT,
    "title" TEXT NOT NULL,
    "agreedPesewas" INTEGER NOT NULL,
    "upfrontPesewas" INTEGER NOT NULL DEFAULT 0,
    "fundedPesewas" INTEGER NOT NULL DEFAULT 0,
    "fundingStatus" "FlexFundingStatus" NOT NULL DEFAULT 'UNFUNDED',
    "flexEligible" BOOLEAN NOT NULL DEFAULT false,
    "fullPayRequired" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FlexPlanBooking_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FlexInstallment" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "kind" "FlexPaymentKind" NOT NULL DEFAULT 'INSTALLMENT',
    "amountPesewas" INTEGER NOT NULL,
    "paidPesewas" INTEGER NOT NULL DEFAULT 0,
    "dueOn" TIMESTAMP(3) NOT NULL,
    "status" "FlexInstallmentStatus" NOT NULL DEFAULT 'SCHEDULED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FlexInstallment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FlexMilestone" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "planBookingId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "amountPesewas" INTEGER NOT NULL,
    "fundedPesewas" INTEGER NOT NULL DEFAULT 0,
    "requiresUpfront" BOOLEAN NOT NULL DEFAULT false,
    "cannotPause" BOOLEAN NOT NULL DEFAULT false,
    "status" "FlexMilestoneStatus" NOT NULL DEFAULT 'AWAITING_FUNDING',
    "pauseInstructed" BOOLEAN NOT NULL DEFAULT false,
    "partnerPausedAck" BOOLEAN NOT NULL DEFAULT false,
    "dueOn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FlexMilestone_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FlexPayment" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "installmentId" TEXT,
    "kind" "FlexPaymentKind" NOT NULL,
    "status" "FlexPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "reference" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "amountPesewas" INTEGER NOT NULL,
    "verifiedPesewas" INTEGER,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FlexPayment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FlexAllocation" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "planBookingId" TEXT,
    "milestoneId" TEXT,
    "bucket" "FlexAllocationBucket" NOT NULL,
    "amountPesewas" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FlexAllocation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FlexLedgerEntry" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "paymentId" TEXT,
    "allocationId" TEXT,
    "type" "FlexLedgerEntryType" NOT NULL,
    "amountPesewas" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'GHS',
    "memo" TEXT,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FlexLedgerEntry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FlexApproval" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "planBookingId" TEXT,
    "agencyId" TEXT,
    "creatorId" TEXT,
    "status" "FlexApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "proposedSnapshot" JSONB,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FlexApproval_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FlexAuditLog" (
    "id" TEXT NOT NULL,
    "planId" TEXT,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FlexAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FlexPolicy_key_key" ON "FlexPolicy"("key");
CREATE UNIQUE INDEX "FlexPartnerSettings_scopeKey_key" ON "FlexPartnerSettings"("scopeKey");
CREATE INDEX "FlexPartnerSettings_agencyId_scope_idx" ON "FlexPartnerSettings"("agencyId", "scope");
CREATE INDEX "FlexPartnerSettings_creatorId_scope_idx" ON "FlexPartnerSettings"("creatorId", "scope");
CREATE INDEX "FlexPartnerSettings_listingId_idx" ON "FlexPartnerSettings"("listingId");
CREATE INDEX "FlexPartnerSettings_packageId_idx" ON "FlexPartnerSettings"("packageId");
CREATE INDEX "FlexPartnerSettings_rateCardId_idx" ON "FlexPartnerSettings"("rateCardId");
CREATE INDEX "FlexPaymentPlan_clientId_status_createdAt_idx" ON "FlexPaymentPlan"("clientId", "status", "createdAt");
CREATE INDEX "FlexPaymentPlan_status_createdAt_idx" ON "FlexPaymentPlan"("status", "createdAt");
CREATE INDEX "FlexPaymentPlan_deliveryStatus_idx" ON "FlexPaymentPlan"("deliveryStatus");
CREATE INDEX "FlexPlanBooking_planId_idx" ON "FlexPlanBooking"("planId");
CREATE INDEX "FlexPlanBooking_mediaBookingId_idx" ON "FlexPlanBooking"("mediaBookingId");
CREATE INDEX "FlexPlanBooking_rateCardBookingItemId_idx" ON "FlexPlanBooking"("rateCardBookingItemId");
CREATE INDEX "FlexPlanBooking_agencyId_idx" ON "FlexPlanBooking"("agencyId");
CREATE INDEX "FlexPlanBooking_creatorId_idx" ON "FlexPlanBooking"("creatorId");
CREATE UNIQUE INDEX "FlexInstallment_planId_sequence_key" ON "FlexInstallment"("planId", "sequence");
CREATE INDEX "FlexInstallment_planId_status_idx" ON "FlexInstallment"("planId", "status");
CREATE INDEX "FlexInstallment_status_dueOn_idx" ON "FlexInstallment"("status", "dueOn");
CREATE UNIQUE INDEX "FlexMilestone_planBookingId_sequence_key" ON "FlexMilestone"("planBookingId", "sequence");
CREATE INDEX "FlexMilestone_planId_status_idx" ON "FlexMilestone"("planId", "status");
CREATE UNIQUE INDEX "FlexPayment_reference_key" ON "FlexPayment"("reference");
CREATE UNIQUE INDEX "FlexPayment_idempotencyKey_key" ON "FlexPayment"("idempotencyKey");
CREATE INDEX "FlexPayment_planId_status_createdAt_idx" ON "FlexPayment"("planId", "status", "createdAt");
CREATE INDEX "FlexPayment_installmentId_idx" ON "FlexPayment"("installmentId");
CREATE INDEX "FlexAllocation_paymentId_idx" ON "FlexAllocation"("paymentId");
CREATE INDEX "FlexAllocation_planId_idx" ON "FlexAllocation"("planId");
CREATE INDEX "FlexAllocation_planBookingId_idx" ON "FlexAllocation"("planBookingId");
CREATE INDEX "FlexAllocation_milestoneId_idx" ON "FlexAllocation"("milestoneId");
CREATE INDEX "FlexLedgerEntry_planId_createdAt_idx" ON "FlexLedgerEntry"("planId", "createdAt");
CREATE INDEX "FlexLedgerEntry_paymentId_idx" ON "FlexLedgerEntry"("paymentId");
CREATE INDEX "FlexApproval_planId_status_idx" ON "FlexApproval"("planId", "status");
CREATE INDEX "FlexApproval_planBookingId_idx" ON "FlexApproval"("planBookingId");
CREATE INDEX "FlexApproval_creatorId_idx" ON "FlexApproval"("creatorId");
CREATE INDEX "FlexAuditLog_planId_createdAt_idx" ON "FlexAuditLog"("planId", "createdAt");
CREATE INDEX "FlexAuditLog_actorId_createdAt_idx" ON "FlexAuditLog"("actorId", "createdAt");
CREATE INDEX "FlexAuditLog_action_createdAt_idx" ON "FlexAuditLog"("action", "createdAt");

ALTER TABLE "FlexPartnerSettings" ADD CONSTRAINT "FlexPartnerSettings_agencyId_fkey" FOREIGN KEY ("agencyId") REFERENCES "MediaAgency"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlexPartnerSettings" ADD CONSTRAINT "FlexPartnerSettings_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlexPartnerSettings" ADD CONSTRAINT "FlexPartnerSettings_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MediaListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlexPartnerSettings" ADD CONSTRAINT "FlexPartnerSettings_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "MediaListingPackage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlexPartnerSettings" ADD CONSTRAINT "FlexPartnerSettings_rateCardId_fkey" FOREIGN KEY ("rateCardId") REFERENCES "RateCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "FlexPaymentPlan" ADD CONSTRAINT "FlexPaymentPlan_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlexPaymentPlan" ADD CONSTRAINT "FlexPaymentPlan_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "FlexPolicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FlexPlanBooking" ADD CONSTRAINT "FlexPlanBooking_planId_fkey" FOREIGN KEY ("planId") REFERENCES "FlexPaymentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlexPlanBooking" ADD CONSTRAINT "FlexPlanBooking_mediaBookingId_fkey" FOREIGN KEY ("mediaBookingId") REFERENCES "MediaBooking"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FlexPlanBooking" ADD CONSTRAINT "FlexPlanBooking_rateCardBookingItemId_fkey" FOREIGN KEY ("rateCardBookingItemId") REFERENCES "RateCardBookingItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FlexPlanBooking" ADD CONSTRAINT "FlexPlanBooking_agencyId_fkey" FOREIGN KEY ("agencyId") REFERENCES "MediaAgency"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FlexPlanBooking" ADD CONSTRAINT "FlexPlanBooking_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FlexInstallment" ADD CONSTRAINT "FlexInstallment_planId_fkey" FOREIGN KEY ("planId") REFERENCES "FlexPaymentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "FlexMilestone" ADD CONSTRAINT "FlexMilestone_planId_fkey" FOREIGN KEY ("planId") REFERENCES "FlexPaymentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlexMilestone" ADD CONSTRAINT "FlexMilestone_planBookingId_fkey" FOREIGN KEY ("planBookingId") REFERENCES "FlexPlanBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "FlexPayment" ADD CONSTRAINT "FlexPayment_planId_fkey" FOREIGN KEY ("planId") REFERENCES "FlexPaymentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlexPayment" ADD CONSTRAINT "FlexPayment_installmentId_fkey" FOREIGN KEY ("installmentId") REFERENCES "FlexInstallment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FlexAllocation" ADD CONSTRAINT "FlexAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "FlexPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlexAllocation" ADD CONSTRAINT "FlexAllocation_planId_fkey" FOREIGN KEY ("planId") REFERENCES "FlexPaymentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlexAllocation" ADD CONSTRAINT "FlexAllocation_planBookingId_fkey" FOREIGN KEY ("planBookingId") REFERENCES "FlexPlanBooking"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FlexAllocation" ADD CONSTRAINT "FlexAllocation_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "FlexMilestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FlexLedgerEntry" ADD CONSTRAINT "FlexLedgerEntry_planId_fkey" FOREIGN KEY ("planId") REFERENCES "FlexPaymentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlexLedgerEntry" ADD CONSTRAINT "FlexLedgerEntry_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "FlexPayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FlexLedgerEntry" ADD CONSTRAINT "FlexLedgerEntry_allocationId_fkey" FOREIGN KEY ("allocationId") REFERENCES "FlexAllocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FlexApproval" ADD CONSTRAINT "FlexApproval_planId_fkey" FOREIGN KEY ("planId") REFERENCES "FlexPaymentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlexApproval" ADD CONSTRAINT "FlexApproval_planBookingId_fkey" FOREIGN KEY ("planBookingId") REFERENCES "FlexPlanBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlexApproval" ADD CONSTRAINT "FlexApproval_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FlexAuditLog" ADD CONSTRAINT "FlexAuditLog_planId_fkey" FOREIGN KEY ("planId") REFERENCES "FlexPaymentPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FlexAuditLog" ADD CONSTRAINT "FlexAuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "FlexPolicy" (
    "id",
    "key",
    "currency",
    "adminFeeBps",
    "newClientDepositBps",
    "verifiedClientDepositBps",
    "trustedClientDepositBps",
    "premiumClientDepositBps",
    "enterpriseClientDepositBps",
    "mediaDefaults",
    "allowedFrequencies",
    "maxDurationDays",
    "reminderDays",
    "createdAt",
    "updatedAt"
) VALUES (
    '7f1e0000-0000-4000-8000-00000000f1e1',
    'default',
    'GHS',
    0,
    5000,
    4000,
    3000,
    2000,
    NULL,
    '{"TV":{"depositBps":4000,"frequency":"WEEKLY"},"RADIO":{"depositBps":3000,"frequency":"WEEKLY"},"BILLBOARD":{"depositBps":6000,"frequency":"MILESTONE"},"DIGITAL":{"depositBps":4000,"frequency":"WEEKLY"},"INFLUENCER_MARKETING":{"depositBps":5000,"frequency":"MILESTONE"},"VIDEO_CLIPPING":{"depositBps":5000,"frequency":"MILESTONE"}}'::jsonb,
    ARRAY['WEEKLY', 'BIWEEKLY', 'MONTHLY']::"FlexFrequency"[],
    180,
    ARRAY[7, 3, 1, 0]::INTEGER[],
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
);
