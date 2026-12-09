import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft, ArrowRight, CalendarDays, Globe, MapPin, Megaphone, Pencil, Star, Users, Wallet } from "lucide-react";
import { SocialLinks } from "@/components/social-links";
import { getAuthUserId } from "@/lib/getAuthUserId";
import { getPublicClientProfile } from "@/lib/public-client-profile";
import { eventPath, formatGhs } from "@/lib/events";
import { BrandReviews, Stars } from "./_components/brand-reviews";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const profile = await getPublicClientProfile(id).catch(() => null);
  return { title: profile ? `${profile.displayName} - Brand | Payollar` : "Brand | Payollar" };
}

function budgetLabel(campaign) {
  const min = Number(campaign.budgetMin);
  const max = Number(campaign.budgetMax);
  const hasMin = Number.isFinite(min) && min > 0;
  const hasMax = Number.isFinite(max) && max > 0;
  if (hasMin && hasMax) return min === max ? formatGhs(min) : `${formatGhs(min)} – ${formatGhs(max)}`;
  if (hasMax) return `Up to ${formatGhs(max)}`;
  if (hasMin) return `From ${formatGhs(min)}`;
  return "Budget on request";
}

function Card({ title, count, action, children, id }) {
  return (
    <section id={id} className="scroll-mt-28 rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)] md:p-6">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold text-slate-950">
          {title}
          {count ? <span className="ml-2 text-sm font-normal text-slate-400">{count}</span> : null}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function SideStat({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <span className="inline-flex items-center gap-2 text-sm text-slate-500">
        <Icon className="h-4 w-4 text-slate-400" />
        {label}
      </span>
      <span className="text-sm font-semibold tabular-nums text-slate-950">{value}</span>
    </div>
  );
}

function safeInternalPath(value) {
  const path = String(value || "").trim();
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  if (path.includes("://")) return null;
  return path;
}

function brandBackLink({ returnTo, returnLabel, viewerRole }) {
  const href = safeInternalPath(returnTo);
  if (href) {
    return {
      href,
      label: String(returnLabel || "").trim() || "Back",
    };
  }
  if (viewerRole === "MEDIA_AGENCY") {
    return { href: "/media-agency/requests", label: "Back to requests" };
  }
  if (viewerRole === "CLIENT") {
    return { href: "/client", label: "Back to dashboard" };
  }
  return { href: "/campaigns", label: "Back to campaigns" };
}

export default async function BrandProfilePage({ params, searchParams }) {
  const { id } = await params;
  const query = (await searchParams) || {};

  const auth = await getAuthUserId().catch(() => null);
  if (!auth?.userId) redirect(`/sign-in?redirect_url=/brands/${id}`);

  const profile = await getPublicClientProfile(id, auth.userId);
  if (!profile) notFound();

  const {
    displayName,
    contactName,
    imageUrl,
    about,
    memberSince,
    website,
    socials,
    campaignsPosted,
    creatorsHired,
    activeCampaigns,
    upcomingEvents,
    reviewCount,
    averageRating,
    reviews,
    isOwner,
    viewerRole,
    canReview,
    myReview,
  } = profile;

  const back = brandBackLink({
    returnTo: query.returnTo,
    returnLabel: query.returnLabel,
    viewerRole,
  });

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 pt-4 md:pt-6">
      <Link href={back.href} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-950">
        <ArrowLeft className="h-4 w-4" />
        {back.label}
      </Link>

      <section className="mt-4 overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
        <div className="relative h-32 bg-gradient-to-br from-slate-950 via-slate-900 to-[#6d28d9] md:h-44">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(167,139,250,0.35),transparent_55%)]" />
        </div>
        <div className="px-5 pb-6 md:px-8">
          <div className="relative z-10 -mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-3xl bg-slate-100 ring-4 ring-white sm:h-28 sm:w-28">
                {imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imageUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-3xl font-semibold text-slate-500">
                    {displayName.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0 sm:pt-[4.25rem]">
                <h1 className="truncate text-2xl font-semibold tracking-tight text-slate-950 md:text-3xl">{displayName}</h1>
                <p className="mt-1 text-sm text-slate-500">
                  {contactName ? `${contactName} · ` : ""}On Payollar since {format(new Date(memberSince), "MMMM yyyy")}
                </p>
                <a href="#reviews" className="mt-2 inline-flex items-center gap-2 text-sm">
                  {reviewCount > 0 ? (
                    <>
                      <Stars value={averageRating} />
                      <span className="font-semibold text-slate-950">{averageRating.toFixed(1)}</span>
                      <span className="text-slate-500">
                        ({reviewCount} review{reviewCount === 1 ? "" : "s"})
                      </span>
                    </>
                  ) : (
                    <>
                      <Star className="h-4 w-4 text-slate-300" />
                      <span className="text-slate-500">No reviews yet</span>
                    </>
                  )}
                </a>
              </div>
            </div>
            {isOwner ? (
              <Link
                href="/client/settings"
                className="inline-flex items-center justify-center gap-2 self-start rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50 sm:mt-[4.25rem]"
              >
                <Pencil className="h-4 w-4" />
                Edit profile
              </Link>
            ) : null}
          </div>

          {website || socials.length > 0 || isOwner ? (
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
              {website ? (
                <a
                  href={website.href}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-flex h-[42px] items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 transition hover:bg-slate-50"
                >
                  <Globe className="h-4 w-4 text-slate-500" />
                  {website.label}
                </a>
              ) : null}
              {socials.length > 0 ? <SocialLinks links={socials} variant="icons" theme="light" /> : null}
              {isOwner && !website && socials.length === 0 ? (
                <Link href="/client/settings" className="text-sm text-slate-500 hover:text-slate-950">
                  Add your website and social links so creators can find you online.
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          <Card title="About">
            {about ? (
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600">{about}</p>
            ) : (
              <p className="text-sm text-slate-400">
                {isOwner ? (
                  <>
                    You haven&apos;t added an about section yet.{" "}
                    <Link href="/client/settings" className="font-medium text-slate-900 underline">
                      Add one
                    </Link>{" "}
                    so creators know who you are.
                  </>
                ) : (
                  "This brand hasn't added an about section yet."
                )}
              </p>
            )}
          </Card>

          <Card title="Open campaigns" count={activeCampaigns.length || null}>
            {activeCampaigns.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-[#f7f8fc] px-6 py-8 text-center text-sm text-slate-500">
                No campaigns are open right now.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {activeCampaigns.map((campaign) => (
                  <Link
                    key={campaign.id}
                    href={`/campaigns/${campaign.id}`}
                    className="group flex flex-col rounded-2xl border border-slate-200 bg-[#f7f8fc] p-4 transition hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_12px_30px_rgba(15,23,42,0.08)]"
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-slate-600 ring-1 ring-slate-200">
                        <Megaphone className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-950 group-hover:underline">{campaign.title}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{campaign.category}</p>
                      </div>
                    </div>
                    <div className="mt-3 space-y-1.5 text-xs text-slate-500">
                      <p className="inline-flex items-center gap-1.5">
                        <Wallet className="h-3.5 w-3.5 text-slate-400" />
                        {budgetLabel(campaign)}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {campaign.location}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                        Apply by {format(new Date(campaign.deadline), "MMM d")}
                      </p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-slate-900">
                      View campaign
                      <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {upcomingEvents.length > 0 ? (
            <Card title="Events hosted" count={upcomingEvents.length}>
              <div className="grid gap-3 sm:grid-cols-2">
                {upcomingEvents.map((event) => (
                  <Link
                    key={event.id}
                    href={eventPath(event.slug)}
                    className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-[#f7f8fc] p-3 transition hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_12px_30px_rgba(15,23,42,0.08)]"
                  >
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-slate-900 via-slate-800 to-[#6d28d9]">
                      {event.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={event.imageUrl} alt="" className="h-full w-full object-cover" />
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-950 group-hover:underline">{event.title}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {format(new Date(event.startsAt), "MMM d, yyyy")} · {event.city}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </Card>
          ) : null}

          <Card title="Reviews" count={reviewCount || null} id="reviews">
            <BrandReviews
              brandId={profile.id}
              averageRating={averageRating}
              reviewCount={reviewCount}
              reviews={reviews}
              canReview={canReview}
              myReview={myReview}
              viewerRole={viewerRole}
              isOwner={isOwner}
            />
          </Card>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
            <h2 className="text-base font-semibold text-slate-950">At a glance</h2>
            <div className="mt-2 divide-y divide-slate-100">
              <SideStat icon={Megaphone} label="Campaigns posted" value={campaignsPosted} />
              <SideStat icon={Users} label="Creators hired" value={creatorsHired} />
              <SideStat icon={CalendarDays} label="Open campaigns" value={activeCampaigns.length} />
              <SideStat icon={Star} label="Rating" value={reviewCount > 0 ? `${averageRating.toFixed(1)} / 5` : "New"} />
            </div>
          </div>

          {!isOwner && activeCampaigns.length > 0 ? (
            <Link
              href={`/campaigns/${activeCampaigns[0].id}`}
              className="flex items-center justify-between gap-3 rounded-[24px] bg-slate-950 p-5 text-white transition hover:bg-slate-900"
            >
              <span>
                <span className="block text-sm font-semibold">Work with {displayName}</span>
                <span className="mt-0.5 block text-xs text-slate-300">
                  {activeCampaigns.length} open campaign{activeCampaigns.length === 1 ? "" : "s"}
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
