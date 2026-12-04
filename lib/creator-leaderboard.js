/** Creator leaderboard: real scoring + date windows for the Trophy UI kit.**

/** Single source of truth for how points, win rate and score are calculated. */
export const LEADERBOARD_WEIGHTS = {
  COMPLETED_BOOKING: 4200,
  BOOKED_BOOKING: 1800,
  CAMPAIGN_ACCEPT: 2500,
  QUALIFIED_REFERRAL: 1500,
  BOOKED_IN_SCORE: 0.35,
  REFERRAL_IN_SCORE: 0.5,
};

export function pointsFor({ completed = 0, booked = 0, productRevenue = 0, campaignsAccepted = 0, referralsQualified = 0 } = {}) {
  return Math.round(
    completed * LEADERBOARD_WEIGHTS.COMPLETED_BOOKING +
      booked * LEADERBOARD_WEIGHTS.BOOKED_BOOKING +
      Number(productRevenue || 0) +
      campaignsAccepted * LEADERBOARD_WEIGHTS.CAMPAIGN_ACCEPT +
      referralsQualified * LEADERBOARD_WEIGHTS.QUALIFIED_REFERRAL
  );
}

export function winRateFor({ completed = 0, cancelled = 0, campaignsAccepted = 0, campaignsRejected = 0 } = {}) {
  const wins = completed + campaignsAccepted;
  const total = wins + cancelled + campaignsRejected;
  return total <= 0 ? 0 : Math.round((wins / total) * 100);
}

export function scoreFor({ completed = 0, booked = 0, cancelled = 0, campaignsAccepted = 0, campaignsRejected = 0, referralsQualified = 0 } = {}) {
  const numerator =
    completed + campaignsAccepted + booked * LEADERBOARD_WEIGHTS.BOOKED_IN_SCORE + referralsQualified * LEADERBOARD_WEIGHTS.REFERRAL_IN_SCORE;
  const denominator = cancelled + campaignsRejected + 1;
  return Number((numerator / denominator).toFixed(2));
}

/** Build one ranked entry from in-memory activity buckets (already date-filtered). */
export function computeLeaderboardEntry({ creator, appointments = [], applications = [], purchases = [], referrals = [] }) {
  const completed = appointments.filter((a) => a.status === "COMPLETED").length;
  const booked = appointments.filter((a) => a.status === "SCHEDULED" || a.status === "COMPLETED").length;
  const cancelled = appointments.filter((a) => a.status === "CANCELLED").length;
  const campaignsAccepted = applications.filter((a) => a.status === "ACCEPTED").length;
  const campaignsRejected = applications.filter((a) => a.status === "REJECTED").length;
  const productRevenue = purchases.reduce((sum, sale) => sum + Number(sale.amount || 0), 0);
  const referralsQualified = referrals.length;

  return {
    userId: creator.id,
    userName: creator.name || "Creator",
    specialty: creator.specialty || "Creator",
    avatarUrl: creator.imageUrl || null,
    completed,
    booked,
    cancelled,
    campaignsAccepted,
    campaignsRejected,
    productRevenue,
    referralsQualified,
    value: pointsFor({ completed, booked, productRevenue, campaignsAccepted, referralsQualified }),
    winRate: winRateFor({ completed, cancelled, campaignsAccepted, campaignsRejected }),
    score: scoreFor({ completed, booked, cancelled, campaignsAccepted, campaignsRejected, referralsQualified }),
    rankChange: 0,
  };
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function daysAgo(days, from = new Date()) {
  const next = new Date(from);
  next.setHours(12, 0, 0, 0);
  next.setDate(next.getDate() - days);
  return next;
}

/**
 * Real date windows. `from`/`to` are Date objects; `previousFrom`/`previousTo`
 * is the equal-length window right before, used for rank change.
 */
export function getLeaderboardWindows(now = new Date()) {
  const end = new Date(now);
  end.setHours(12, 0, 0, 0);
  const seasonStart = new Date(Date.UTC(end.getFullYear(), end.getMonth() >= 8 ? 8 : 0, 1));
  const window = (from) => {
    const length = end.getTime() - from.getTime();
    return { from, to: end, previousFrom: new Date(from.getTime() - length), previousTo: from };
  };
  return {
    "24h": { id: "24h", label: "24h", ...window(new Date(end.getTime() - 24 * 60 * 60 * 1000)) },
    "7d": { id: "7d", label: "7D", ...window(daysAgo(7, end)) },
    "30d": { id: "30d", label: "30D", ...window(daysAgo(30, end)) },
    seasonal: { id: "seasonal", label: "Seasonal", ...window(seasonStart) },
  };
}

function buildRuns(now = new Date()) {
  const windows = getLeaderboardWindows(now);
  return Object.fromEntries(
    Object.entries(windows).map(([id, w]) => [
      id,
      { id, label: w.label, fromDate: isoDate(w.from), toDate: isoDate(w.to) },
    ])
  );
}

export const LEADERBOARD_RUNS = buildRuns();

export const LEADERBOARD_RUN_OPTIONS = Object.values(LEADERBOARD_RUNS).map((run) => ({
  id: run.id,
  label: run.label,
}));

/** Next Monday 00:00 local — used for the reset countdown. */
export function getLeaderboardResetAt(now = new Date()) {
  const next = new Date(now);
  next.setHours(0, 0, 0, 0);
  const day = next.getDay(); // 0 Sun … 6 Sat
  const daysUntilMonday = day === 0 ? 1 : day === 1 ? 7 : 8 - day;
  next.setDate(next.getDate() + daysUntilMonday);
  return next;
}

export function formatLeaderboardMetric(entry, sortId = "rank") {
  if (sortId === "winRate") {
    return {
      value: entry.winRate ?? 0,
      displayValue: `${Math.round(entry.winRate ?? 0)}%`,
      label: "Win rate",
    };
  }
  if (sortId === "score") {
    const score = Number(entry.score ?? 0);
    return {
      value: score,
      displayValue: score.toFixed(2),
      label: "Score",
    };
  }
  const points = Number(entry.value ?? 0);
  return {
    value: points,
    displayValue:
      points >= 1000
        ? points.toLocaleString("en-GH")
        : String(points),
    label: "Points",
  };
}

function tierForValue(value) {
  if (value >= 250000) return "Legend";
  if (value >= 200000) return "Elite";
  if (value >= 150000) return "Pro";
  if (value >= 100000) return "Rising";
  return "Rookie";
}

/** Sample board so the page always has a full podium + rankings UI. */
export const CREATOR_LEADERBOARD_DEMO = [
  { userId: "c-1", userName: "Ama Mensah", specialty: "Influencer", avatarUrl: "https://i.pravatar.cc/96?img=32", value: 289400, completed: 42, booked: 21, campaignsAccepted: 6, campaignsRejected: 2, referralsQualified: 4, winRate: 64, score: 1.23, rankChange: 2 },
  { userId: "c-2", userName: "Kwame Boateng", specialty: "Musician", avatarUrl: "https://i.pravatar.cc/96?img=12", value: 251800, completed: 38, booked: 24, campaignsAccepted: 4, campaignsRejected: 3, referralsQualified: 2, winRate: 58, score: 1.11, rankChange: -1 },
  { userId: "c-3", userName: "Efua Addo", specialty: "Actor", avatarUrl: "https://i.pravatar.cc/96?img=15", value: 238300, completed: 35, booked: 19, campaignsAccepted: 5, campaignsRejected: 2, referralsQualified: 1, winRate: 61, score: 1.08, rankChange: 1 },
  { userId: "c-4", userName: "Yaw Owusu", specialty: "Creator", avatarUrl: "https://i.pravatar.cc/96?img=33", value: 221700, completed: 31, booked: 22, campaignsAccepted: 3, campaignsRejected: 4, referralsQualified: 3, winRate: 55, score: 0.97, rankChange: 0 },
  { userId: "c-5", userName: "Akosua Darko", specialty: "Model", avatarUrl: "https://i.pravatar.cc/96?img=47", value: 210900, completed: 29, booked: 18, campaignsAccepted: 2, campaignsRejected: 1, referralsQualified: 0, winRate: 62, score: 1.04, rankChange: 3 },
  { userId: "c-6", userName: "Kofi Asante", specialty: "DJ", avatarUrl: "https://i.pravatar.cc/96?img=11", value: 199500, completed: 27, booked: 20, campaignsAccepted: 3, campaignsRejected: 5, referralsQualified: 2, winRate: 52, score: 0.91, rankChange: -2 },
  { userId: "c-7", userName: "Abena Sarpong", specialty: "Host", avatarUrl: "https://i.pravatar.cc/96?img=5", value: 187200, completed: 24, booked: 17, campaignsAccepted: 1, campaignsRejected: 2, referralsQualified: 1, winRate: 57, score: 0.88, rankChange: 1 },
  { userId: "c-8", userName: "Nana Serwaa", specialty: "Influencer", avatarUrl: "https://i.pravatar.cc/96?img=20", value: 176800, completed: 22, booked: 16, campaignsAccepted: 2, campaignsRejected: 3, referralsQualified: 0, winRate: 49, score: 0.82, rankChange: 0 },
  { userId: "c-9", userName: "Fiifi Lamptey", specialty: "Comedian", avatarUrl: "https://i.pravatar.cc/96?img=52", value: 169300, completed: 20, booked: 15, campaignsAccepted: 1, campaignsRejected: 1, referralsQualified: 1, winRate: 54, score: 0.79, rankChange: -1 },
  { userId: "c-10", userName: "Adwoa Poku", specialty: "Creator", avatarUrl: "https://i.pravatar.cc/96?img=29", value: 158100, completed: 18, booked: 14, campaignsAccepted: 2, campaignsRejected: 2, referralsQualified: 2, winRate: 51, score: 0.74, rankChange: 2 },
  { userId: "c-11", userName: "Kojo Frimpong", specialty: "Photographer", avatarUrl: "https://i.pravatar.cc/96?img=8", value: 142600, completed: 16, booked: 13, campaignsAccepted: 1, campaignsRejected: 3, referralsQualified: 0, winRate: 48, score: 0.69, rankChange: 0 },
  { userId: "c-12", userName: "Maame Esi", specialty: "Dancer", avatarUrl: "https://i.pravatar.cc/96?img=45", value: 130900, completed: 14, booked: 12, campaignsAccepted: 0, campaignsRejected: 2, referralsQualified: 0, winRate: 46, score: 0.63, rankChange: -3 },
];

export function shapeCreatorLeaderboard(entries, { currentUserId, sortId = "rank" } = {}) {
  const ranked = [...entries].map((entry, index) => {
    const rank = index + 1;
    const tier = tierForValue(entry.value);
    const metric = formatLeaderboardMetric(entry, sortId);
    const extras = [
      entry.campaignsAccepted ? `${entry.campaignsAccepted} campaigns` : null,
      entry.referralsQualified ? `${entry.referralsQualified} invites` : null,
    ].filter(Boolean);
    return {
      ...entry,
      rank,
      byline: [entry.specialty || "Creator", tier, ...extras].join(" · "),
      displayValue: metric.displayValue,
      metricLabel: metric.label,
      displayed:
        rank <= 10 ||
        entry.userId === currentUserId ||
        rank >= entries.length - 1,
    };
  });

  const podiumRankings = ranked.slice(0, 3).map((entry) => ({
    userId: entry.userId,
    userName: entry.userName,
    specialty: entry.specialty,
    rank: entry.rank,
    value: entry.value,
    displayValue: entry.displayValue,
    metricLabel: entry.metricLabel,
    avatarUrl: entry.avatarUrl,
  }));

  const rankings = ranked.map((entry) => ({
    userId: entry.userId,
    userName: entry.userName,
    specialty: entry.specialty,
    rank: entry.rank,
    value: entry.value,
    displayValue: entry.displayValue,
    metricLabel: entry.metricLabel,
    byline: entry.byline,
    avatarUrl: entry.avatarUrl,
    rankChange: entry.rankChange,
    displayed: entry.displayed,
  }));

  return { podiumRankings, rankings, entries: ranked, metricLabel: formatLeaderboardMetric({}, sortId).label };
}
