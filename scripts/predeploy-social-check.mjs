/**
 * Pre-deploy smoke check for social follower sync.
 *
 *   node --env-file=.env scripts/predeploy-social-check.mjs
 */

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

function ok(label) {
  console.log(`✓ ${label}`);
}
function fail(label, detail) {
  console.error(`✗ ${label}${detail ? ` — ${detail}` : ""}`);
}

async function main() {
  let failed = 0;

  const required = ["DATABASE_URL", "YOUTUBE_API_KEY", "CRON_SECRET"];
  for (const key of required) {
    if (String(process.env[key] || "").trim()) ok(`env ${key}`);
    else {
      fail(`env ${key}`, "missing");
      failed += 1;
    }
  }

  try {
    await db.$queryRaw`SELECT 1`;
    ok("database reachable");
  } catch (error) {
    fail("database reachable", error.message);
    failed += 1;
  }

  try {
    const cols = await db.$queryRawUnsafe(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'SocialConnection'
    `);
    if (cols.length >= 10) ok(`SocialConnection table (${cols.length} cols)`);
    else {
      fail("SocialConnection table", "missing or incomplete");
      failed += 1;
    }
  } catch (error) {
    fail("SocialConnection table", error.message);
    failed += 1;
  }

  try {
    const count = await db.socialConnection.count();
    ok(`Prisma socialConnection model (rows=${count})`);
  } catch (error) {
    fail("Prisma socialConnection model", error.message);
    failed += 1;
  }

  // Quick live lookups
  try {
    const key = process.env.YOUTUBE_API_KEY;
    const qs = new URLSearchParams({
      part: "statistics",
      forHandle: "GoogleDevelopers",
      key,
    });
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?${qs}`
    );
    const data = await res.json();
    const subs = data?.items?.[0]?.statistics?.subscriberCount;
    if (subs) ok(`YouTube API (GoogleDevelopers=${subs})`);
    else {
      fail("YouTube API", data?.error?.message || res.status);
      failed += 1;
    }
  } catch (error) {
    fail("YouTube API", error.message);
    failed += 1;
  }

  try {
    const res = await fetch("https://countik.com/api/exist/tiktok", {
      headers: {
        Accept: "application/json,text/plain,*/*",
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Referer: "https://countik.com/",
        Origin: "https://countik.com",
      },
    });
    const raw = await res.text();
    const data = JSON.parse(raw);
    if (data?.followerCount != null) {
      ok(`TikTok public lookup (tiktok=${data.followerCount})`);
    } else {
      fail("TikTok public lookup", res.status);
      failed += 1;
    }
  } catch (error) {
    fail("TikTok public lookup", error.message);
    failed += 1;
  }

  try {
    const res = await fetch("https://api.fxtwitter.com/nasa", {
      headers: {
        Accept: "application/json",
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
    });
    const data = await res.json().catch(() => null);
    const followers = data?.user?.followers ?? data?.user?.followers_count;
    if (followers != null) ok(`X public lookup (nasa=${followers})`);
    else {
      fail("X public lookup", data?.message || res.status);
      failed += 1;
    }
  } catch (error) {
    fail("X public lookup", error.message);
    failed += 1;
  }

  try {
    const res = await fetch("https://www.linkedin.com/company/linkedin/", {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      redirect: "follow",
    });
    const html = await res.text();
    const og =
      html.match(/([\d,]+)\s+followers\s+on\s+LinkedIn/i)?.[1] ||
      html.match(/"followerCount"\s*:\s*(\d+)/i)?.[1];
    if (og) ok(`LinkedIn company lookup (linkedin=${og})`);
    else {
      fail("LinkedIn company lookup", res.status);
      failed += 1;
    }
  } catch (error) {
    fail("LinkedIn company lookup", error.message);
    failed += 1;
  }

  console.log("");
  if (failed) {
    console.error(`Predeploy check failed (${failed}).`);
    process.exitCode = 1;
  } else {
    console.log("All predeploy social checks passed.");
    console.log("Remember to set YOUTUBE_API_KEY + CRON_SECRET on Vercel.");
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
