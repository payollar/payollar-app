import { feesOnPesewas, sumFees } from "./fees.js";
import { evaluateBooking } from "./eligibility.js";
import { assertPesewas, bpsOf, ghsToPesewas, pesewasToGhs, sumPesewas } from "./money.js";
import {
  allocateDeposit,
  buildPrincipalSchedule,
  buildWeeklyMilestones,
  durationWeeksFrom,
} from "./schedule.js";

export class FlexQuoteError extends Error {
  constructor(message) {
    super(message);
    this.name = "FlexQuoteError";
  }
}

const FREQUENCIES = new Set(["WEEKLY", "BIWEEKLY", "MONTHLY", "MILESTONE"]);

/**
 * Server quote. Caller-supplied installment amounts are ignored.
 * Full-pay bookings stay off the Flex schedule.
 * Fees sit on top of the tax-inclusive campaign value, matching Pay in Full.
 */
export function quoteFlexPlan({
  policy,
  clientCategory = "NEW",
  frequency = "WEEKLY",
  depositBps = null,
  preferredWeekday = null,
  startsOn = null,
  endsOn = null,
  durationWeeks = null,
  bookings = [],
  settingsByScopeKey = {},
  clientBlocked = false,
}) {
  if (!policy) throw new FlexQuoteError("A Flex policy is required");
  if (!FREQUENCIES.has(frequency)) throw new FlexQuoteError(`Unsupported frequency ${frequency}`);
  if (!Array.isArray(bookings) || bookings.length === 0) {
    throw new FlexQuoteError("Add at least one booking");
  }

  const weeks = durationWeeksFrom({
    durationWeeks,
    startsOn,
    endsOn,
    dayCount: bookings.reduce((max, booking) => Math.max(max, Number(booking.dayCount) || 0), 0),
  });
  if (!weeks) throw new FlexQuoteError("Campaign duration is required");

  const feeRates = {
    platformFeeBps: policy.platformFeeBps ?? 1000,
    adminFeeBps: policy.adminFeeBps ?? 0,
    processingFeeBps: policy.processingFeeBps ?? 195,
  };

  const evaluated = bookings.map((booking, index) => {
    const agreedPesewas = bookingAmount(booking);
    const result = evaluateBooking({
      booking: { ...booking, agreedPesewas, clientBlocked },
      policy,
      clientCategory,
      frequency,
      settingsByScopeKey,
      campaignWeeks: weeks,
    });
    const milestones = buildWeeklyMilestones({
      agreedPesewas,
      startsOn: booking.startsOn || startsOn,
      weeks: result.weeks || weeks,
      cannotPause: Boolean(booking.cannotPause),
    });
    return {
      key: booking.key || booking.id || `booking-${index + 1}`,
      title: booking.title || "Booking",
      mediaType: booking.mediaType || null,
      agencyId: booking.agencyId || null,
      creatorId: booking.creatorId || null,
      ...result,
      milestones,
    };
  });

  const flexBookings = evaluated.filter((booking) => booking.flexEligible);
  const fullPayBookings = evaluated.filter((booking) => booking.fullPayRequired);
  const flexAgreed = sumPesewas(flexBookings.map((booking) => booking.agreedPesewas));
  const requiredDeposit = sumPesewas(flexBookings.map((booking) => booking.requiredDepositPesewas));

  let deposit = requiredDeposit;
  let depositAdjusted = false;
  if (depositBps != null && flexAgreed > 0) {
    if (!Number.isInteger(depositBps) || depositBps < 0 || depositBps > 10000) {
      throw new FlexQuoteError("Deposit percent is out of range");
    }
    const requested = Math.min(flexAgreed, bpsOf(flexAgreed, depositBps));
    if (requested < requiredDeposit) depositAdjusted = true;
    deposit = Math.max(requiredDeposit, requested);
  }
  const schedule =
    flexAgreed > 0
      ? buildPrincipalSchedule({
          agreedPesewas: flexAgreed,
          depositPesewas: deposit,
          frequency,
          startsOn,
          weeks,
          preferredWeekday,
        }).map((line) => ({
          ...line,
          ...feesOnPesewas(line.principalPesewas, feeRates),
        }))
      : [];

  const withDeposit = allocateDeposit(
    flexBookings.flatMap((booking) =>
      booking.milestones.map((milestone) => ({
        ...milestone,
        bookingKey: booking.key,
      }))
    ),
    deposit
  );

  const fullPay = fullPayBookings.map((booking) => ({
    key: booking.key,
    title: booking.title,
    mediaType: booking.mediaType,
    reason: booking.reason,
    ...feesOnPesewas(booking.agreedPesewas, feeRates),
  }));

  return {
    currency: policy.currency || "GHS",
    clientCategory,
    frequency,
    startsOn,
    durationWeeks: weeks,
    flex: {
      eligible: flexBookings.length > 0,
      agreedPesewas: flexAgreed,
      agreedGhs: pesewasToGhs(flexAgreed),
      minimumDepositPesewas: requiredDeposit,
      minimumDepositGhs: pesewasToGhs(requiredDeposit),
      depositPesewas: deposit,
      depositGhs: pesewasToGhs(deposit),
      depositAdjusted,
      finalSettlementOn: schedule.length ? schedule[schedule.length - 1].dueOn : null,
      schedule: schedule.map(withGhs),
      totals: withGhs(sumFees(schedule)),
      milestones: withDeposit,
    },
    fullPay: fullPay.map(withGhs),
    fullPayTotals: withGhs(sumFees(fullPay)),
    bookings: evaluated.map((booking) => ({
      key: booking.key,
      title: booking.title,
      mediaType: booking.mediaType,
      agencyId: booking.agencyId,
      creatorId: booking.creatorId,
      flexEligible: booking.flexEligible,
      fullPayRequired: booking.fullPayRequired,
      reason: booking.reason,
      agreedPesewas: booking.agreedPesewas,
      agreedGhs: pesewasToGhs(booking.agreedPesewas),
      requiredDepositPesewas: booking.requiredDepositPesewas,
      requiredDepositGhs: pesewasToGhs(booking.requiredDepositPesewas),
      milestones: booking.flexEligible
        ? withDeposit.filter((milestone) => milestone.bookingKey === booking.key)
        : booking.milestones,
    })),
  };
}

function bookingAmount(booking) {
  if (Number.isInteger(booking.agreedPesewas)) return assertPesewas(booking.agreedPesewas);
  if (booking.agreedGhs != null) return ghsToPesewas(booking.agreedGhs);
  if (booking.total != null) return ghsToPesewas(booking.total);
  throw new FlexQuoteError("Each booking needs a total");
}

function withGhs(line) {
  return {
    ...line,
    principalGhs: pesewasToGhs(line.principalPesewas),
    platformFeeGhs: pesewasToGhs(line.platformFeePesewas),
    adminFeeGhs: pesewasToGhs(line.adminFeePesewas),
    processingFeeGhs: pesewasToGhs(line.processingFeePesewas),
    chargeGhs: pesewasToGhs(line.chargePesewas),
  };
}
