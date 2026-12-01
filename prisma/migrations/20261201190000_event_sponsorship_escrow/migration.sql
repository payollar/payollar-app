-- Event sponsorship escrow: sponsor pays Payollar's Paystack account, admin releases to the organizer later.
ALTER TABLE "EventPartnership" ADD COLUMN "paidAt" TIMESTAMP(3),
ADD COLUMN "paystackReference" TEXT,
ADD COLUMN "platformFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "processingFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "releasedAt" TIMESTAMP(3),
ADD COLUMN "releaseReference" TEXT,
ADD COLUMN "releaseNote" TEXT,
ADD COLUMN "releasedById" TEXT;

CREATE UNIQUE INDEX "EventPartnership_paystackReference_key" ON "EventPartnership"("paystackReference");
