import { formatFollowerCount } from "@/lib/campaign-followers";
import { socialLinksForDisplay } from "@/lib/creator-socials";

/** Map SocialConnection rows → { platformId: formatted followers string } */
export function followerLabelsFromConnections(connections = []) {
  const labels = {};
  for (const row of connections) {
    if (!row?.platform) continue;
    if (row.status && row.status !== "active") continue;
    if (row.hiddenFollowers) {
      labels[row.platform] = "Hidden";
      continue;
    }
    const formatted = formatFollowerCount(row.followerCount);
    if (formatted) labels[row.platform] = formatted;
  }
  return labels;
}

/** Merge synced follower counts into social link objects for SocialLinks. */
export function socialLinksWithFollowers(handles = {}, connections = []) {
  const labels = followerLabelsFromConnections(connections);
  return socialLinksForDisplay(handles).map((link) => {
    const platformId =
      link.network === "x" ? "x" : link.network;
    const followers = labels[platformId] || labels[link.network];
    return followers ? { ...link, followers } : link;
  });
}

export function connectionByPlatform(connections = [], platform) {
  return (connections || []).find((row) => row.platform === platform) || null;
}
