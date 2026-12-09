const CLOSED = new Set(["PAID", "CANCELLED"]);

function utcDay(value) {
  const date = new Date(value);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function daysUntilDue(dueOn, today) {
  return Math.round((utcDay(dueOn) - utcDay(today)) / 86400000);
}

/** Installments whose due date is exactly 7, 3, 1, or 0 days away. */
export function selectReminders(installments, today, reminderDays = [7, 3, 1, 0]) {
  const wanted = new Set(reminderDays);
  const due = [];
  for (const installment of installments) {
    if (CLOSED.has(installment.status)) continue;
    if ((installment.paidPesewas || 0) >= installment.amountPesewas) continue;
    if (!installment.dueOn) continue;
    const daysBefore = daysUntilDue(installment.dueOn, today);
    if (!wanted.has(daysBefore)) continue;
    due.push({
      installmentId: installment.id,
      planId: installment.planId,
      kind: `D${daysBefore}`,
      daysBefore,
    });
  }
  return due;
}
