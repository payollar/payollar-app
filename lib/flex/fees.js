import { MEDIA_PAYSTACK_FEE_RATE, MEDIA_PLATFORM_FEE_RATE } from "../media-fees.js";
import { assertPesewas } from "./money.js";

export const PLATFORM_FEE_BPS = Math.round(MEDIA_PLATFORM_FEE_RATE * 10000);
export const PROCESSING_FEE_BPS = Math.round(MEDIA_PAYSTACK_FEE_RATE * 10000);

/**
 * Fees on one cleared amount. Processing is grossed up the same way as
 * Pay in Full: Paystack deducts its fee from the charge, and the client covers it.
 * Admin fee defaults to 0. Quote totals add these line charges, so a plan
 * collected in several payments can differ by a pesewa from one charge of the whole.
 */
export function feesOnPesewas(
  principalPesewas,
  { platformFeeBps = PLATFORM_FEE_BPS, adminFeeBps = 0, processingFeeBps = PROCESSING_FEE_BPS } = {}
) {
  const principal = assertPesewas(principalPesewas);
  if (principal < 0) {
    throw new Error("Fee principal cannot be negative");
  }
  const platformFeePesewas = Math.round((principal * platformFeeBps) / 10000);
  const adminFeePesewas = Math.round((principal * adminFeeBps) / 10000);
  const beforeProcessing = principal + platformFeePesewas + adminFeePesewas;
  const chargePesewas = Math.round((beforeProcessing * 10000) / (10000 - processingFeeBps));
  const processingFeePesewas = chargePesewas - beforeProcessing;

  return {
    principalPesewas: principal,
    platformFeePesewas,
    adminFeePesewas,
    processingFeePesewas,
    chargePesewas,
  };
}

export function sumFees(lines) {
  return lines.reduce(
    (total, line) => ({
      principalPesewas: total.principalPesewas + line.principalPesewas,
      platformFeePesewas: total.platformFeePesewas + line.platformFeePesewas,
      adminFeePesewas: total.adminFeePesewas + line.adminFeePesewas,
      processingFeePesewas: total.processingFeePesewas + line.processingFeePesewas,
      chargePesewas: total.chargePesewas + line.chargePesewas,
    }),
    {
      principalPesewas: 0,
      platformFeePesewas: 0,
      adminFeePesewas: 0,
      processingFeePesewas: 0,
      chargePesewas: 0,
    }
  );
}
