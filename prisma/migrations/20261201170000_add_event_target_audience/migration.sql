-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "audienceNote" TEXT,
ADD COLUMN     "targetAudience" TEXT[] DEFAULT ARRAY[]::TEXT[];
