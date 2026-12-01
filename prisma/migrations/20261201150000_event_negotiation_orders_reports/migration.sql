-- AlterEnum
ALTER TYPE "EventPartnershipStatus" ADD VALUE IF NOT EXISTS 'COMPLETED';

-- CreateEnum
CREATE TYPE "EventProposalMessageType" AS ENUM ('TEXT', 'OFFER', 'COUNTER', 'ACCEPT', 'DECLINE', 'WITHDRAW', 'SYSTEM');

-- CreateEnum
CREATE TYPE "EventDeliverableParty" AS ENUM ('ORGANIZER', 'PARTNER');

-- CreateEnum
CREATE TYPE "EventDeliverableStatus" AS ENUM ('PENDING', 'DELIVERED', 'CONFIRMED');

-- CreateEnum
CREATE TYPE "EventReportStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REVISION_REQUESTED');

-- AlterTable
ALTER TABLE "EventProposal" ADD COLUMN "lastOfferBy" TEXT NOT NULL DEFAULT 'PARTNER';

-- AlterTable
ALTER TABLE "EventPartnership"
  ADD COLUMN "cashSentAt" TIMESTAMP(3),
  ADD COLUMN "cashReference" TEXT,
  ADD COLUMN "cashNote" TEXT,
  ADD COLUMN "cashReceivedAt" TIMESTAMP(3),
  ADD COLUMN "completedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "EventProposalMessage" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "senderId" TEXT,
    "senderSide" TEXT NOT NULL,
    "type" "EventProposalMessageType" NOT NULL DEFAULT 'TEXT',
    "body" TEXT,
    "cashAmount" DOUBLE PRECISION,
    "inKindValue" DOUBLE PRECISION,
    "inKindDescription" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventProposalMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventDeliverable" (
    "id" TEXT NOT NULL,
    "partnershipId" TEXT NOT NULL,
    "party" "EventDeliverableParty" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "EventDeliverableStatus" NOT NULL DEFAULT 'PENDING',
    "proofUrl" TEXT,
    "proofNote" TEXT,
    "deliveredAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventDeliverable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventReport" (
    "id" TEXT NOT NULL,
    "partnershipId" TEXT NOT NULL,
    "status" "EventReportStatus" NOT NULL DEFAULT 'SUBMITTED',
    "summary" TEXT NOT NULL,
    "attendance" INTEGER,
    "reach" INTEGER,
    "highlights" TEXT,
    "proofLinks" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "proofImages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "feedback" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EventProposalMessage_proposalId_createdAt_idx" ON "EventProposalMessage"("proposalId", "createdAt");

-- CreateIndex
CREATE INDEX "EventDeliverable_partnershipId_sortOrder_idx" ON "EventDeliverable"("partnershipId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "EventReport_partnershipId_key" ON "EventReport"("partnershipId");

-- AddForeignKey
ALTER TABLE "EventProposalMessage" ADD CONSTRAINT "EventProposalMessage_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "EventProposal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventDeliverable" ADD CONSTRAINT "EventDeliverable_partnershipId_fkey" FOREIGN KEY ("partnershipId") REFERENCES "EventPartnership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventReport" ADD CONSTRAINT "EventReport_partnershipId_fkey" FOREIGN KEY ("partnershipId") REFERENCES "EventPartnership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: every existing proposal gets an opening OFFER message so threads are never empty.
INSERT INTO "EventProposalMessage" ("id", "proposalId", "senderId", "senderSide", "type", "body", "cashAmount", "inKindValue", "inKindDescription", "createdAt")
SELECT gen_random_uuid()::text, p."id", p."proposerId", 'PARTNER', 'OFFER', p."message", p."cashAmount", p."inKindValue", p."inKindDescription", p."createdAt"
FROM "EventProposal" p;

-- Backfill: countered proposals keep the organizer's counter as the current terms.
UPDATE "EventProposal"
SET "lastOfferBy" = 'ORGANIZER',
    "cashAmount" = COALESCE("counterCashAmount", "cashAmount"),
    "inKindValue" = COALESCE("counterInKindValue", "inKindValue"),
    "status" = 'PENDING'
WHERE "status" = 'COUNTERED';
