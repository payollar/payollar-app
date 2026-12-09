/** Client-safe helpers to keep a pending team invite across sign-up / verify. */

export const TEAM_INVITE_COOKIE = "payollar_team_invite";
const MAX_AGE_SEC = 60 * 60 * 24 * 14; // 14 days

export function storeTeamInviteToken(token) {
  if (typeof document === "undefined") return;
  const value = String(token || "").trim();
  if (!value) return;
  document.cookie = `${TEAM_INVITE_COOKIE}=${encodeURIComponent(value)}; path=/; max-age=${MAX_AGE_SEC}; samesite=lax`;
}

export function readTeamInviteToken() {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${TEAM_INVITE_COOKIE}=`));
  if (!match) return null;
  try {
    return decodeURIComponent(match.slice(TEAM_INVITE_COOKIE.length + 1)) || null;
  } catch {
    return null;
  }
}

export function clearTeamInviteToken() {
  if (typeof document === "undefined") return;
  document.cookie = `${TEAM_INVITE_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

export function teamInvitePath(token) {
  const value = String(token || "").trim();
  return value ? `/invite/${value}` : null;
}
