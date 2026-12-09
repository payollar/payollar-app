CREATE TABLE "FlexClientRestriction" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "flexBlocked" BOOLEAN NOT NULL DEFAULT false,
    "category" "FlexClientCategory",
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FlexClientRestriction_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FlexClientRestriction_clientId_key" ON "FlexClientRestriction"("clientId");

ALTER TABLE "FlexClientRestriction" ADD CONSTRAINT "FlexClientRestriction_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
