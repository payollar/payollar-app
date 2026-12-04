import { ArrowRight, BadgeCheck, CheckCircle2, User } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { creatorProfilePath } from "@/lib/creator-profile-url";
import { singularSpecialtyLabel } from "@/lib/specialities";

function shortRate(service) {
  const number = Number(service?.rate);
  if (!Number.isFinite(number)) return null;
  const amount = number.toLocaleString("en-GH");
  if (service.rateType === "PER_SESSION") return `GH₵ ${amount}/session`;
  if (service.rateType === "FIXED") return `GH₵ ${amount}`;
  return `GH₵ ${amount}/hr`;
}

export function DoctorCard({ doctor }) {
  const profileBase = creatorProfilePath(doctor);
  const price = shortRate(doctor.services?.[0]);
  const name = doctor.name || "Talent";
  const verified = doctor.verificationStatus === "VERIFIED";
  const handle = doctor.username ? `@${doctor.username}` : name;
  const completedSessions = doctor._count?.creatorAppointments ?? 0;
  const specialty = singularSpecialtyLabel(doctor.specialty);
  const subtitle = [price, specialty].filter(Boolean).join(" · ");

  return (
    <article className="group flex h-full flex-col rounded-[1.35rem] bg-white p-1.5 shadow-[0_2px_16px_-6px_rgba(15,23,42,0.12)] ring-1 ring-slate-900/5">
      <Link
        href={profileBase}
        className="relative block aspect-[4/5] shrink-0 overflow-hidden rounded-[1.05rem] bg-gradient-to-br from-[#ede9fe] via-[#f8f7ff] to-[#e0e7ff]"
        aria-label={`View ${name}'s profile`}
      >
        {doctor.imageUrl ? (
          <Image
            src={doctor.imageUrl}
            alt={name}
            fill
            className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          />
        ) : (
          <span className="flex h-full items-center justify-center text-[#6d28d9]">
            <User className="h-10 w-10 opacity-60" />
          </span>
        )}
        {completedSessions > 0 ? (
          <span
            className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/40 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md"
            title={`${completedSessions} completed sessions`}
          >
            <CheckCircle2 className="h-3 w-3" />
            {completedSessions}
            <span className="hidden font-medium text-white/80 min-[420px]:inline">
              sessions
            </span>
          </span>
        ) : null}
      </Link>

      <div className="flex flex-col gap-2 px-1.5 pb-1 pt-2.5 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <span className="flex items-center gap-1">
            <span className="truncate text-[13px] font-semibold tracking-tight text-slate-950">
              {handle}
            </span>
            {verified ? (
              <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-label="Verified" />
            ) : null}
          </span>
          {subtitle ? (
            <span className="block truncate text-[11px] text-slate-500">{subtitle}</span>
          ) : null}
        </div>

        <Link
          href={profileBase}
          className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-1.5 rounded-full bg-slate-950 px-3.5 text-[13px] font-semibold text-white transition hover:bg-slate-800 lg:w-auto"
        >
          Book
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </article>
  );
}
