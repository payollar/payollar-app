import { db } from "@/lib/prisma";
import { DEFAULT_FLEX_POLICY } from "@/lib/flex/policy-defaults";

/**
 * Insert the default Flex policy once. Later admin edits are left in place.
 * Does not create payment plans and does not write MediaInvoice rows.
 */
export async function ensureDefaultFlexPolicy(client = db) {
  return client.flexPolicy.upsert({
    where: { key: DEFAULT_FLEX_POLICY.key },
    update: {},
    create: DEFAULT_FLEX_POLICY,
  });
}
