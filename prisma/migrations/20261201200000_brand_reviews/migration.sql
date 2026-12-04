-- Creators can review the brands (clients) they have worked with.
CREATE TABLE "BrandReview" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrandReview_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BrandReview_brandId_reviewerId_key" ON "BrandReview"("brandId", "reviewerId");

CREATE INDEX "BrandReview_brandId_createdAt_idx" ON "BrandReview"("brandId", "createdAt");

ALTER TABLE "BrandReview" ADD CONSTRAINT "BrandReview_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "BrandReview" ADD CONSTRAINT "BrandReview_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
