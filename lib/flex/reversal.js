/**
 * A correction is a new reversal. Collected plan balance moves.
 * Paid installment rows stay paid. Existing ledger lines are not edited.
 */
export function buildReversal({ plan, amountPesewas, memo }) {
  if (!Number.isInteger(amountPesewas) || amountPesewas <= 0) {
    throw new Error("Enter the amount to reverse");
  }
  const note = String(memo || "").trim();
  if (note.length < 3) throw new Error("Add a short reason for the reversal");
  if (plan.status === "COMPLETED" || plan.status === "CANCELLED") {
    throw new Error("A closed plan stays closed");
  }
  if (amountPesewas > plan.paidPesewas) {
    throw new Error("Reversal cannot exceed what has been collected");
  }
  return {
    paidPesewas: plan.paidPesewas - amountPesewas,
    outstandingPesewas: plan.outstandingPesewas + amountPesewas,
    entry: {
      type: "REVERSAL",
      amountPesewas,
      memo: note.slice(0, 300),
    },
  };
}
