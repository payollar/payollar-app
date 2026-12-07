/**
 * Manually trigger the social sync cron locally or against a deployed URL.
 *
 * Local (hits localhost):
 *   node --env-file=.env scripts/run-social-sync-cron.mjs
 *
 * Production:
 *   CRON_BASE_URL=https://payollar.com node --env-file=.env scripts/run-social-sync-cron.mjs
 */

const secret = String(process.env.CRON_SECRET || "").trim();
if (!secret) {
  console.error("Missing CRON_SECRET in env");
  process.exit(1);
}

const base = String(
  process.env.CRON_BASE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000"
).replace(/\/$/, "");

const onlyMissing = process.argv.includes("--only-missing");
const url = new URL(`${base}/api/cron/sync-socials`);
if (onlyMissing) url.searchParams.set("onlyMissing", "1");

console.log(`POST ${url.toString()}`);

const res = await fetch(url, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${secret}`,
    Accept: "application/json",
  },
});

const text = await res.text();
let body;
try {
  body = JSON.parse(text);
} catch {
  body = text;
}

console.log("status", res.status);
console.log(typeof body === "string" ? body : JSON.stringify(body, null, 2));

if (!res.ok) process.exit(1);
