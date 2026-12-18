-- Multi-select media verticals for agencies (signup can pick more than one)
ALTER TABLE "MediaAgency" ADD COLUMN IF NOT EXISTS "mediaTypes" "MediaType"[] DEFAULT ARRAY[]::"MediaType"[];

-- Backfill from existing primaryMediaType
UPDATE "MediaAgency"
SET "mediaTypes" = ARRAY["primaryMediaType"]
WHERE "primaryMediaType" IS NOT NULL
  AND (cardinality("mediaTypes") = 0 OR "mediaTypes" IS NULL);
