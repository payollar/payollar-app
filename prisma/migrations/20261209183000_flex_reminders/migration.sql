CREATE TABLE "FlexReminder" (
    "id" TEXT NOT NULL,
    "installmentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FlexReminder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FlexReminder_installmentId_kind_key" ON "FlexReminder"("installmentId", "kind");
CREATE INDEX "FlexReminder_sentAt_idx" ON "FlexReminder"("sentAt");

ALTER TABLE "FlexReminder" ADD CONSTRAINT "FlexReminder_installmentId_fkey" FOREIGN KEY ("installmentId") REFERENCES "FlexInstallment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
