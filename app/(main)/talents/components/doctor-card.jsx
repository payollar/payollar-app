import { ArrowRight, BadgeCheck, CheckCircle2, User, Users } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { creatorProfilePath } from "@/lib/creator-profile-url";
import { singularSpecialtyLabel } from "@/lib/specialities";
import { parseSocialHandlesFromUrls } from "@/lib/creator-socials";
import { SocialPlatformIcon } from "@/components/social-platform-icon";
import { socialLinksWithFollowers } from "@/lib/social-stats";
import { formatFollowerCount } from "@/lib/campaign-followers";

function shortBio(value, max = 86) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

function followerRank(value) {
  const raw = String(value || "").trim().toUpperCase();
  if (!raw) return 0;
  if (raw.endsWith("M")) return (parseFloat(raw) || 0) * 1e6;
  if (raw.endsWith("K")) return (parseFloat(raw) || 0) * 1e3;
  return Number(raw) || 0;
}

/** Sum synced follower counts across platforms. */
function totalAudience(connections = []) {
  const total = (connections || []).reduce((sum, row) => {
    if (row?.status === "removed" || row?.hiddenFollowers) return sum;
    const count = Number(row?.followerCount);
    return Number.isFinite(count) && count > 0 ? sum + count : sum;
  }, 0);
  return total > 0 ? total : null;
}

/** Top platforms with synced counts; branded pills stay readable. */
function socialsForCard(handles, connections) {
  const links = socialLinksWithFollowers(handles, connections || []);
  const ranked = links
    .filter((link) => Boolean(link.followers))
    .sort((a, b) => followerRank(b.followers) - followerRank(a.followers));

  if (ranked.length > 0) return ranked.slice(0, 3);
  return links.slice(0, 3);
}

export function DoctorCard({ doctor }) {
  const profileBase = creatorProfilePath(doctor);
  const name = doctor.name || "Talent";
  const verified = doctor.verificationStatus === "VERIFIED";
  const handle = doctor.username ? `@${doctor.username}` : name;
  const completedSessions = doctor._count?.creatorAppointments ?? 0;
  const specialty = singularSpecialtyLabel(doctor.specialty);
  const bio = shortBio(doctor.description);
  const { handles } = parseSocialHandlesFromUrls(doctor.portfolioUrls || []);
  const socials = socialsForCard(handles, doctor.socialConnections);
  const totalFollowers = totalAudience(doctor.socialConnections);
  const totalLabel = formatFollowerCount(totalFollowers);

  return (
    <article className="group flex h-full flex-col rounded-[1.25rem] bg-white p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/[0.06] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgba(15,23,42,0.05),0_16px_32px_-14px_rgba(15,23,42,0.28)]">
      <Link
        href={profileBase}
        className="relative block aspect-[1/1] shrink-0 overflow-hidden rounded-[0.95rem] bg-slate-100"
        aria-label={`View ${name}'s profile`}
      >
        {doctor.imageUrl ? (
          <Image
            src={doctor.imageUrl}
            alt={name}
            fill
            className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          />
        ) : (
          <span className="flex h-full items-center justify-center text-slate-300">
            <User className="h-10 w-10" />
          </span>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/25 to-transparent opacity-0 transition group-hover:opacity-100" />

        {totalLabel ? (
          <span
            className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md"
            title={`${totalLabel} total followers across platforms`}
          >
            <Users className="h-3 w-3" />
            {totalLabel}
          </span>
        ) : null}
        {completedSessions > 0 ? (
          <span
            className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md"
            title={`${completedSessions} completed sessions`}
          >
            <CheckCircle2 className="h-3 w-3" />
            {completedSessions}
          </span>
        ) : null}
      </Link>

      <div className="flex flex-1 flex-col px-2 pb-1.5 pt-2.5">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1">
            <h3 className="truncate text-[13px] font-semibold tracking-tight text-slate-950">
              {handle}
            </h3>
            {verified ? (
              <BadgeCheck
                className="h-3.5 w-3.5 shrink-0 text-sky-500"
                aria-label="Verified"
              />
            ) : null}
          </div>
          <p className="mt-1 line-clamp-2 min-h-[2.1rem] text-[11.5px] leading-[1.35] text-slate-500">
            {bio || specialty || "Creator on Payollar"}
          </p>
        </div>

        <div className="mt-2.5 min-h-[1.75rem]">
          {socials.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {socials.map((social) => (
                <a
                  key={social.network}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={
                    social.followers
                      ? `${name} on ${social.label} · ${social.followers}`
                      : `${name} on ${social.label}`
                  }
                  title={
                    social.followers
                      ? `${social.label} · ${social.followers}`
                      : social.label
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#f4f5f7] py-1 pl-1 pr-2.5 transition hover:bg-[#eceef2]"
                >
                  <span className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-white shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.04]">
                    <SocialPlatformIcon
                      platform={social.network}
                      className="h-2.5 w-2.5"
                      branded
                    />
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums tracking-tight text-slate-800">
                    {social.followers || social.label}
                  </span>
                </a>
              ))}
            </div>
          ) : (
            <span className="inline-flex items-center rounded-full bg-[#f4f5f7] px-2.5 py-1 text-[11px] font-medium text-slate-500">
              {specialty || "Creator"}
            </span>
          )}
        </div>

        <div className="mt-auto pt-3">
          <Link
            href={profileBase}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-slate-950 text-[12.5px] font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98]"
          >
            Book
            <ArrowRight className="h-3.5 w-3.5 opacity-90 transition group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}
