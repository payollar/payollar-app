import { assertPesewas, splitPesewas } from "./money.js";

export function parseUtcDate(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || ""));
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

export function formatUtcDate(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addUtcDays(isoDate, days) {
  const date = parseUtcDate(isoDate);
  if (!date) return null;
  date.setUTCDate(date.getUTCDate() + days);
  return formatUtcDate(date);
}

export function daysInclusive(startsOn, endsOn) {
  const start = parseUtcDate(startsOn);
  const end = parseUtcDate(endsOn);
  if (!start || !end) return null;
  const diff = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  return diff > 0 ? diff : null;
}

/** Latest date on or before `isoDate` that falls on `weekday` (0 Sunday – 6 Saturday). */
export function onOrBeforeWeekday(isoDate, weekday) {
  if (weekday == null || weekday === "") return isoDate;
  const date = parseUtcDate(isoDate);
  const day = Number(weekday);
  if (!date || !Number.isInteger(day) || day < 0 || day > 6) return isoDate;
  const delta = (date.getUTCDay() - day + 7) % 7;
  date.setUTCDate(date.getUTCDate() - delta);
  return formatUtcDate(date);
}

export function durationWeeksFrom({ durationWeeks, startsOn, endsOn, dayCount }) {
  const counted = Number.isInteger(Number(dayCount)) && Number(dayCount) > 0 ? Number(dayCount) : 0;
  const span = Math.max(daysInclusive(startsOn, endsOn) || 0, counted);
  if (span > 0) return Math.max(1, Math.ceil(span / 7));
  if (Number.isInteger(durationWeeks) && durationWeeks > 0) return durationWeeks;
  return null;
}

/**
 * Weekly slices of a booking. The first slice starts on the launch date.
 * Remainder pesewas sit on the last week.
 */
export function buildWeeklyMilestones({ agreedPesewas, startsOn, weeks, cannotPause = false }) {
  const count = weeks > 0 ? weeks : 1;
  const amounts = splitPesewas(assertPesewas(agreedPesewas), count);
  return amounts.map((amountPesewas, index) => ({
    sequence: index + 1,
    label: `Week ${index + 1}`,
    amountPesewas,
    dueOn: startsOn ? addUtcDays(startsOn, index * 7) : null,
    requiresUpfront: index === 0 || cannotPause,
    cannotPause: Boolean(cannotPause),
  }));
}

/**
 * Principal payments for the flex total. The deposit is payment 1.
 * Weekly plans use one payment per week, due on or before that week starts.
 * The final payment is never later than the last week.
 */
export function buildPrincipalSchedule({
  agreedPesewas,
  depositPesewas,
  frequency,
  startsOn,
  weeks,
  preferredWeekday = null,
}) {
  const agreed = assertPesewas(agreedPesewas);
  const deposit = assertPesewas(depositPesewas);
  if (deposit > agreed) {
    throw new Error("Deposit cannot exceed the campaign value");
  }

  const paymentCount = paymentCountFor(frequency, weeks, deposit, agreed);
  const rest = splitPesewas(agreed - deposit, Math.max(1, paymentCount - 1));
  const principals = deposit === agreed ? [deposit] : [deposit, ...rest];

  return principals.map((amountPesewas, index) => {
    const weekIndex = dueWeekIndex(frequency, index, weeks, principals.length);
    const boundary = startsOn ? addUtcDays(startsOn, weekIndex * 7) : null;
    return {
      sequence: index + 1,
      kind: index === 0 ? "DEPOSIT" : index === principals.length - 1 ? "SETTLEMENT" : "INSTALLMENT",
      label: index === 0 ? "Initial deposit" : index === principals.length - 1 ? "Final installment" : `Installment ${index + 1}`,
      dueOn: onOrBeforeWeekday(boundary, preferredWeekday),
      principalPesewas: amountPesewas,
    };
  });
}

function paymentCountFor(frequency, weeks, deposit, agreed) {
  if (deposit === agreed) return 1;
  if (frequency === "BIWEEKLY") return Math.max(1, Math.ceil(weeks / 2));
  if (frequency === "MONTHLY") return Math.max(1, Math.ceil(weeks / 4));
  return Math.max(1, weeks);
}

function dueWeekIndex(frequency, paymentIndex, weeks, paymentCount) {
  const lastWeek = Math.max(0, weeks - 1);
  if (paymentIndex === 0) return 0;
  if (paymentIndex === paymentCount - 1) return lastWeek;
  if (frequency === "BIWEEKLY") return Math.min(lastWeek, paymentIndex * 2);
  if (frequency === "MONTHLY") return Math.min(lastWeek, paymentIndex * 4);
  return Math.min(lastWeek, paymentIndex);
}

export function allocateDeposit(milestones, depositPesewas) {
  let remaining = assertPesewas(depositPesewas);
  const ordered = [...milestones].sort((a, b) => {
    if (a.dueOn && b.dueOn && a.dueOn !== b.dueOn) return a.dueOn < b.dueOn ? -1 : 1;
    return a.sequence - b.sequence;
  });
  const fundedByKey = new Map();
  for (const milestone of ordered) {
    const funded = Math.min(milestone.amountPesewas, remaining);
    remaining -= funded;
    fundedByKey.set(milestone, funded);
  }
  return milestones.map((milestone) => {
    const fundedPesewas = fundedByKey.get(milestone) || 0;
    return {
      ...milestone,
      fundedPesewas,
      fundingStatus:
        fundedPesewas <= 0
          ? "UNFUNDED"
          : fundedPesewas >= milestone.amountPesewas
            ? "FULLY_FUNDED"
            : "PARTIALLY_FUNDED",
    };
  });
}
