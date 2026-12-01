-- CreateEnum
CREATE TYPE "public"."EventStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'REJECTED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."EventProposalStatus" AS ENUM ('PENDING', 'COUNTERED', 'ACCEPTED', 'DECLINED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "public"."EventPartnershipStatus" AS ENUM ('AGREED', 'CANCELLED');

-- CreateTable
CREATE TABLE "public"."Event" (
    "id" TEXT NOT NULL,
    "organizerId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "venue" TEXT,
    "city" TEXT NOT NULL,
    "country" TEXT DEFAULT 'Ghana',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),
    "imageUrl" TEXT,
    "fundingTarget" DOUBLE PRECISION,
    "status" "public"."EventStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "rejectionReason" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EventSponsorshipPackage" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "cashAmount" DOUBLE PRECISION,
    "inKindDescription" TEXT,
    "inKindValue" DOUBLE PRECISION,
    "benefits" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "slots" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventSponsorshipPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EventProposal" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "packageId" TEXT,
    "proposerId" TEXT NOT NULL,
    "cashAmount" DOUBLE PRECISION,
    "inKindDescription" TEXT,
    "inKindValue" DOUBLE PRECISION,
    "message" TEXT,
    "counterCashAmount" DOUBLE PRECISION,
    "counterInKindValue" DOUBLE PRECISION,
    "counterMessage" TEXT,
    "status" "public"."EventProposalStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventProposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EventPartnership" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "cashAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "inKindDescription" TEXT,
    "inKindValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" "public"."EventPartnershipStatus" NOT NULL DEFAULT 'AGREED',
    "agreedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventPartnership_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Event_slug_key" ON "public"."Event"("slug");

-- CreateIndex
CREATE INDEX "Event_status_startsAt_idx" ON "public"."Event"("status", "startsAt");

-- CreateIndex
CREATE INDEX "Event_organizerId_createdAt_idx" ON "public"."Event"("organizerId", "createdAt");

-- CreateIndex
CREATE INDEX "EventSponsorshipPackage_eventId_sortOrder_idx" ON "public"."EventSponsorshipPackage"("eventId", "sortOrder");

-- CreateIndex
CREATE INDEX "EventProposal_eventId_status_idx" ON "public"."EventProposal"("eventId", "status");

-- CreateIndex
CREATE INDEX "EventProposal_proposerId_createdAt_idx" ON "public"."EventProposal"("proposerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EventPartnership_proposalId_key" ON "public"."EventPartnership"("proposalId");

-- CreateIndex
CREATE INDEX "EventPartnership_eventId_status_idx" ON "public"."EventPartnership"("eventId", "status");

-- CreateIndex
CREATE INDEX "EventPartnership_partnerId_idx" ON "public"."EventPartnership"("partnerId");

-- AddForeignKey
ALTER TABLE "public"."Event" ADD CONSTRAINT "Event_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EventSponsorshipPackage" ADD CONSTRAINT "EventSponsorshipPackage_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "public"."Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EventProposal" ADD CONSTRAINT "EventProposal_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "public"."Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EventProposal" ADD CONSTRAINT "EventProposal_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "public"."EventSponsorshipPackage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EventProposal" ADD CONSTRAINT "EventProposal_proposerId_fkey" FOREIGN KEY ("proposerId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EventPartnership" ADD CONSTRAINT "EventPartnership_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "public"."Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EventPartnership" ADD CONSTRAINT "EventPartnership_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "public"."EventProposal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EventPartnership" ADD CONSTRAINT "EventPartnership_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

