-- AlterTable
ALTER TABLE "RateCardSection" ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'spot';
