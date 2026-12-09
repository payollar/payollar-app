-- Store the campaign principal separately from the Paystack charge,
-- and keep the authorization URL so a retried checkout does not open a second charge.
ALTER TABLE "FlexPayment" ADD COLUMN "principalPesewas" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "FlexPayment" ADD COLUMN "authorizationUrl" TEXT;
