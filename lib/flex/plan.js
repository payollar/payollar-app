import { db } from "@/lib/prisma";
import {
  assertFlexPaymentMethod,
  FlexDisabledError,
  isFlexPaymentsEnabled,
} from "@/lib/flex/config";
import { ensureDefaultFlexPolicy } from "@/lib/flex/policy";

/**
 * Open an empty draft plan for a client. Quote, deposit, and Paystack
 * settlement are later phases. This does not confirm a booking or write an invoice.
 */
export async function createDraftFlexPlan(clientId, client = db) {
  if (!isFlexPaymentsEnabled()) {
    throw new FlexDisabledError();
  }
  if (!clientId) {
    throw new Error("A Flex plan needs a client");
  }

  assertFlexPaymentMethod("FLEX");
  const policy = await ensureDefaultFlexPolicy(client);

  return client.flexPaymentPlan.create({
    data: {
      clientId,
      policyId: policy.id,
      paymentMethod: "FLEX",
      status: "DRAFT",
      deliveryStatus: "AWAITING_FUNDING",
      clientCategory: "NEW",
      frequency: "WEEKLY",
      currency: policy.currency,
      adminFeeBps: policy.adminFeeBps,
      agreedPesewas: 0,
      depositPesewas: 0,
      paidPesewas: 0,
      outstandingPesewas: 0,
      termsSnapshot: {
        policyKey: policy.key,
        adminFeeBps: policy.adminFeeBps,
        newClientDepositBps: policy.newClientDepositBps,
        verifiedClientDepositBps: policy.verifiedClientDepositBps,
        trustedClientDepositBps: policy.trustedClientDepositBps,
        premiumClientDepositBps: policy.premiumClientDepositBps,
        allowedFrequencies: policy.allowedFrequencies,
        mediaDefaults: policy.mediaDefaults,
      },
    },
  });
}
