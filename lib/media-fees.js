/**
 * Fees charged on top of an agreed media total at checkout.
 * Client-safe: used by the checkout UI for previews and by the server routes
 * that actually charge the client. Change the rates here only.
 */

/** Payollar's platform fee, as a share of the agreed (tax-inclusive) total. */
export const MEDIA_PLATFORM_FEE_RATE = 0.1;

/**
 * Paystack's processing fee on card / mobile money charges.
 * Verify against Paystack's current Ghana pricing before going live.
 */
export const MEDIA_PAYSTACK_FEE_RATE = 0.0195;

function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/**
 * Grosses the agreed total up so the client pays the processing fee too.
 * Paystack takes its fee from the charge, so:
 *   charge * (1 - rate) = agreed + platform fee
 *
 * Returns the amounts to store and the single amount sent to Paystack.
 */
export function buildMediaCheckoutFees(agreedTotal) {
  const agreed = roundMoney(agreedTotal);
  const platformFee = roundMoney(agreed * MEDIA_PLATFORM_FEE_RATE);
  const beforeProcessing = roundMoney(agreed + platformFee);
  const charge = roundMoney(beforeProcessing / (1 - MEDIA_PAYSTACK_FEE_RATE));
  const processingFee = roundMoney(charge - beforeProcessing);

  return {
    agreedTotal: agreed,
    platformFee,
    processingFee,
    charge,
  };
}
