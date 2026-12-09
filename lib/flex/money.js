/**
 * Payollar Flex amounts are integer pesewas (1 GHS = 100 pesewas).
 * Existing invoices and bookings stay on their current cedis fields.
 */

export class FlexMoneyError extends Error {
  constructor(message) {
    super(message);
    this.name = "FlexMoneyError";
  }
}

export function assertPesewas(value) {
  if (!Number.isInteger(value)) {
    throw new FlexMoneyError("Pesewas must be an integer");
  }
  return value;
}

/** Convert a cedis amount to pesewas. Rejects values that are not finite. */
export function ghsToPesewas(ghs) {
  const value = Number(ghs);
  if (!Number.isFinite(value)) {
    throw new FlexMoneyError("Amount must be a finite number");
  }
  return assertPesewas(Math.round(value * 100));
}

export function pesewasToGhs(pesewas) {
  return assertPesewas(pesewas) / 100;
}

export function sumPesewas(amounts) {
  return amounts.reduce((total, amount) => total + assertPesewas(amount), 0);
}

/** Basis points of an amount, rounded to the nearest pesewa. 10000 = 100%. */
export function bpsOf(pesewas, bps) {
  return Math.round((assertPesewas(pesewas) * bps) / 10000);
}

/** Same share, rounded up so a minimum never falls short of the rule. */
export function bpsOfCeil(pesewas, bps) {
  return Math.ceil((assertPesewas(pesewas) * bps) / 10000);
}

/**
 * Split a pesewa total into equal parts. Any remainder sits on the last part
 * so the parts always add back to the total.
 */
export function splitPesewas(total, parts) {
  const amount = assertPesewas(total);
  if (!Number.isInteger(parts) || parts < 1) {
    throw new FlexMoneyError("Split needs at least one part");
  }
  if (amount < 0) {
    throw new FlexMoneyError("Cannot split a negative amount");
  }
  if (parts === 1) return [amount];
  const base = Math.floor(amount / parts);
  const amounts = Array.from({ length: parts }, () => base);
  amounts[parts - 1] = amount - base * (parts - 1);
  return amounts;
}
