import { bpsOfCeil } from "./money.js";
import { buildPrincipalSchedule } from "./schedule.js";

const FREQUENCIES = new Set(["WEEKLY", "BIWEEKLY", "MONTHLY", "MILESTONE"]);

export function normalizeCounter({ depositBps, frequency, note }) {
  const bps = Number(depositBps);
  if (!Number.isInteger(bps) || bps < 1000 || bps > 10000) {
    throw new Error("Deposit must be between 10% and 100%");
  }
  if (!FREQUENCIES.has(frequency)) {
    throw new Error("Choose weekly, biweekly, monthly, or milestone");
  }
  return {
    depositBps: bps,
    frequency,
    note: note ? String(note).trim().slice(0, 500) : "",
  };
}

/**
 * A counter stays off the live schedule until the client accepts it,
 * and only before any money has been collected.
 */
export function scheduleForCounter({
  agreedPesewas,
  currentDepositPesewas,
  depositBps,
  frequency,
  startsOn,
  weeks,
}) {
  const requested = bpsOfCeil(agreedPesewas, depositBps);
  const depositPesewas = Math.min(agreedPesewas, Math.max(currentDepositPesewas, requested));
  const schedule = buildPrincipalSchedule({
    agreedPesewas,
    depositPesewas,
    frequency,
    startsOn,
    weeks: weeks > 0 ? weeks : 1,
  });
  const total = schedule.reduce((sum, line) => sum + line.principalPesewas, 0);
  if (total !== agreedPesewas) {
    throw new Error("Counter schedule does not match the campaign value");
  }
  return { depositPesewas, frequency, schedule };
}
