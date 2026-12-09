/**
 * Trigger the Payollar Flex reminder and overdue pass.
 *
 *   node --env-file=.env scripts/run-flex-reminders.mjs
 */

const secret = String(process.env.CRON_SECRET || "").trim();
if (!secret) {
  console.error("Missing CRON_SECRET in env");
  process.exit(1);
}

const base = String(
  process.env.CRON_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
).replace(/\/$/, "");
const url = `${base}/api/cron/flex-reminders`;
console.log(`POST ${url}`);

const res = await fetch(url, {
  method: "POST",
  headers: { Authorization: `Bearer ${secret}`, Accept: "application/json" },
});
const text = await res.text();
console.log("status", res.status);
console.log(text);
if (!res.ok) process.exit(1);
