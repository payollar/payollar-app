/**
 * Paystack API helpers for booking payments.
 * Docs: https://paystack.com/docs/api/
 */

const PAYSTACK_BASE = "https://api.paystack.co";

function getSecretKey() {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) {
    throw new Error("PAYSTACK_SECRET_KEY is not set");
  }
  return key;
}

/**
 * Initialize a charge from an integer pesewa amount.
 * Flex uses this so the Paystack amount is not rounded through cedis.
 */
export async function initializeTransactionPesewas({
  amountPesewas,
  email,
  callbackUrl,
  metadata = {},
  currency = "GHS",
}) {
  if (!Number.isInteger(amountPesewas) || amountPesewas <= 0) {
    throw new Error("Paystack amount must be a positive number of pesewas");
  }
  const secretKey = getSecretKey();
  const res = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      amount: amountPesewas,
      currency,
      callback_url: callbackUrl,
      metadata: Object.fromEntries(
        Object.entries(metadata).map(([k, v]) => [k, String(v)])
      ),
    }),
  });

  const data = await res.json();
  if (!data.status || !data.data?.authorization_url) {
    throw new Error(data.message || "Paystack initialization failed");
  }
  return {
    authorizationUrl: data.data.authorization_url,
    reference: data.data.reference,
  };
}

/**
 * Initialize a Paystack transaction.
 * @param {number} params.amount - Amount in cedis. Converted to pesewas for Paystack.
 */
export async function initializeTransaction({
  amount,
  email,
  callbackUrl,
  metadata = {},
  currency = "GHS",
}) {
  const secretKey = getSecretKey();
  // Paystack expects amount in subunits: GHS uses pesewas (1 GHS = 100 pesewas)
  const amountInSubunits = Math.round(Number(amount) * 100);

  const res = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      amount: amountInSubunits,
      currency,
      callback_url: callbackUrl,
      metadata: Object.fromEntries(
        Object.entries(metadata).map(([k, v]) => [k, String(v)])
      ),
    }),
  });

  const data = await res.json();
  if (!data.status || !data.data?.authorization_url) {
    throw new Error(data.message || "Paystack initialization failed");
  }
  return {
    authorizationUrl: data.data.authorization_url,
    reference: data.data.reference,
  };
}

/**
 * Verify a Paystack transaction by reference.
 * @param {string} reference - Transaction reference from Paystack redirect
 */
export async function verifyTransaction(reference) {
  const secretKey = getSecretKey();

  const res = await fetch(
    `${PAYSTACK_BASE}/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
    }
  );

  const data = await res.json();
  if (!data.status || data.data?.status !== "success") {
    return { success: false, error: data.message || "Verification failed" };
  }
  return {
    success: true,
    data: data.data,
    metadata: data.data.metadata || {},
  };
}
