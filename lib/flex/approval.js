/**
 * A Flex plan can take a payment only after every live booking is accepted.
 * Declining the last booking closes the plan.
 */
export function planStatusAfterApprovals({ status, bookings }) {
  if (status !== "PENDING_APPROVAL") return status;
  const live = (bookings || []).filter((booking) => booking.flexEligible && !booking.fullPayRequired);
  if (live.length === 0) return "CANCELLED";
  const accepted = live.every((booking) =>
    (booking.approvals || []).some((approval) => approval.status === "ACCEPTED")
  );
  return accepted ? "PENDING_DEPOSIT" : status;
}
