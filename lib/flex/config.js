/**
 * Payollar Flex feature flag.
 *
 * FLEX_PAYMENTS_ENABLED=true turns on Flex plan creation.
 * Any other value, including an unset variable, leaves it off.
 * Pay in Full does not read this flag.
 *
 * Payollar Capital is reserved on FlexPaymentMethod and stays disabled.
 */

export function isFlexPaymentsEnabled() {
  return process.env.FLEX_PAYMENTS_ENABLED === "true";
}

export class FlexDisabledError extends Error {
  constructor(message = "Payollar Flex is not enabled") {
    super(message);
    this.name = "FlexDisabledError";
  }
}

export class FlexPaymentMethodError extends Error {
  constructor(message) {
    super(message);
    this.name = "FlexPaymentMethodError";
  }
}

export function assertFlexPaymentMethod(method) {
  if (method === "CAPITAL") {
    throw new FlexPaymentMethodError(
      "Payollar Capital is not available"
    );
  }
  if (method !== "FLEX" && method !== "FULL") {
    throw new FlexPaymentMethodError(`Unknown payment method ${method}`);
  }
  return method;
}
