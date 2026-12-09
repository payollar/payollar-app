import Link from "next/link";
import { redirect } from "next/navigation";
import { checkUser } from "@/lib/checkUser";
import { getTeamInviteByToken } from "@/actions/team";
import { AcceptInviteClient } from "./accept-invite-client";

export const dynamic = "force-dynamic";

function authQuery(token, email) {
  const params = new URLSearchParams();
  params.set("redirect_url", `/invite/${token}`);
  if (email) params.set("email", email);
  return params.toString();
}

export default async function TeamInvitePage({ params }) {
  const { token } = await params;
  const result = await getTeamInviteByToken(token);
  const user = await checkUser().catch(() => null);

  if (!result?.success || !result.invite) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col justify-center px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold text-slate-950">Invite unavailable</h1>
        <p className="mt-2 text-sm text-slate-500">
          {result?.error || "This invite link is invalid or has expired."}
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex h-11 items-center justify-center rounded-full bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Go to Payollar
        </Link>
      </div>
    );
  }

  const invite = result.invite;
  if (invite.status === "ACCEPTED" && user) {
    redirect(invite.team.kind === "MEDIA_AGENCY" ? "/media-agency" : "/client");
  }

  const qs = authQuery(token, invite.email);
  const isMedia = invite.team.kind === "MEDIA_AGENCY";
  // Invitees join an existing workspace — use regular sign-up (not agency registration).
  const signInHref = isMedia
    ? `/media-agency/sign-in?${qs}`
    : `/sign-in?${qs}`;
  const signUpHref = `/sign-up?${qs}`;

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col justify-center px-4 py-12">
      <div className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-[0_20px_60px_rgba(15,23,42,0.08)] sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#2563eb]">
          Team invite
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          Join {invite.team.name}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          {invite.invitedBy?.name || "A teammate"} invited{" "}
          <span className="font-medium text-slate-800">{invite.email}</span> to
          their{" "}
          {isMedia ? "media agency" : "brand"} team as{" "}
          {invite.role === "ADMIN" ? "an admin" : "a member"}.
        </p>

        {invite.status !== "PENDING" ? (
          <p className="mt-5 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
            This invite is {invite.status.toLowerCase()}.
          </p>
        ) : (
          <AcceptInviteClient
            token={token}
            inviteEmail={invite.email}
            userEmail={user?.email || null}
            signedIn={Boolean(user)}
            signInHref={signInHref}
            signUpHref={signUpHref}
          />
        )}

        <p className="mt-5 text-center text-xs text-slate-400">
          <Link href="/" className="font-medium text-slate-600 hover:text-slate-950">
            Back to Payollar
          </Link>
        </p>
      </div>
    </div>
  );
}
