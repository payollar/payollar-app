"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  Copy,
  Loader2,
  Mail,
  Shield,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  getTeamWorkspaceAction,
  inviteTeamMember,
  leaveTeam,
  removeTeamMember,
  resendTeamInvite,
  revokeTeamInvite,
} from "@/actions/team";

function initials(name, email) {
  const source = String(name || email || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2);
  if (!source.length) return "?";
  return source.map((part) => part[0]?.toUpperCase()).join("");
}

function roleLabel(role) {
  if (role === "OWNER") return "Owner";
  if (role === "ADMIN") return "Admin";
  return "Member";
}

async function copyText(text) {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function TeamPanel({
  kind,
  className,
  cardClassName = "rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5",
}) {
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("MEMBER");
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState(null);
  const [lastInviteUrl, setLastInviteUrl] = useState(null);

  const load = async ({ quiet = false } = {}) => {
    setLoading(true);
    try {
      const result = await getTeamWorkspaceAction(kind);
      if (!result?.success) {
        setWorkspace(null);
        setLoadError(result?.error || "Unable to load team");
        if (!quiet && result?.error) toast.error(result.error);
        return;
      }
      setLoadError("");
      setWorkspace(result.workspace);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load({ quiet: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const title =
    kind === "MEDIA_AGENCY" ? "Agency team" : "Brand team";
  const description =
    kind === "MEDIA_AGENCY"
      ? "Invite colleagues to help manage listings, requests, and rate cards."
      : "Invite colleagues to help run campaigns, bookings, and creatives.";

  const memberCount = workspace?.members?.length || 0;
  const inviteCount = workspace?.invites?.length || 0;

  const sortedMembers = useMemo(() => {
    const rank = { OWNER: 0, ADMIN: 1, MEMBER: 2 };
    return [...(workspace?.members || [])].sort(
      (a, b) => (rank[a.role] ?? 9) - (rank[b.role] ?? 9)
    );
  }, [workspace?.members]);

  const onInvite = () => {
    const inviteEmail = email.trim();
    if (!inviteEmail) return;
    startTransition(async () => {
      const result = await inviteTeamMember({ kind, email: inviteEmail, role });
      if (!result?.success) {
        toast.error(result?.error || "Could not send invite");
        return;
      }
      if (result.acceptUrl) {
        setLastInviteUrl(result.acceptUrl);
        await copyText(result.acceptUrl);
      }
      if (result.emailed === false) {
        toast.message("Invite created — link copied", {
          description: result.emailError || "Share the invite link manually.",
        });
      } else {
        toast.success(`Invite sent to ${inviteEmail}`, {
          description: result.acceptUrl ? "Invite link also copied" : undefined,
        });
      }
      setEmail("");
      setRole("MEMBER");
      await load({ quiet: true });
    });
  };

  const runMemberAction = (id, fn, successMessage) => {
    setBusyId(id);
    startTransition(async () => {
      try {
        const result = await fn();
        if (!result?.success) {
          toast.error(result?.error || "Something went wrong");
          return;
        }
        if (result.acceptUrl) {
          setLastInviteUrl(result.acceptUrl);
          await copyText(result.acceptUrl);
        }
        toast.success(successMessage);
        await load({ quiet: true });
      } finally {
        setBusyId(null);
      }
    });
  };

  if (loading) {
    return (
      <section className={cn(cardClassName, className)}>
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading team…
        </div>
      </section>
    );
  }

  if (!workspace) {
    return (
      <section className={cn(cardClassName, className)}>
        <h2 className="text-base font-semibold text-slate-950">{title}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {loadError || "Team invites aren’t available yet for this account."}
        </p>
      </section>
    );
  }

  return (
    <section className={cn(cardClassName, className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e8f1ff] text-[#2563eb]">
              <Users className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-950">{title}</h2>
              <p className="text-xs text-slate-500">{workspace.team.name}</p>
            </div>
          </div>
          <p className="mt-2 max-w-xl text-sm text-slate-500">{description}</p>
        </div>
        <p className="text-xs font-medium text-slate-500">
          {memberCount} member{memberCount === 1 ? "" : "s"}
          {inviteCount ? ` · ${inviteCount} pending` : ""}
        </p>
      </div>

      {workspace.canManage ? (
        <form
          className="mt-4 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            onInvite();
          }}
        >
          <p className="text-sm font-semibold text-slate-950">Invite teammate</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_140px_auto]">
            <div className="space-y-1">
              <Label htmlFor="team-invite-email">Email</Label>
              <Input
                id="team-invite-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="h-10 rounded-xl"
                autoComplete="email"
              />
            </div>
            <div className="space-y-1">
              <Label>Role</Label>
              <Select value={role} onValueChange={setRole}>
                <SelectTrigger className="h-10 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MEMBER">Member</SelectItem>
                  <SelectItem value="ADMIN">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button
                type="submit"
                className="h-10 w-full rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] sm:w-auto"
                disabled={pending || !email.trim()}
              >
                {pending && !busyId ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                Send invite
              </Button>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Admins can invite and remove members. Members can access the shared
            workspace. We’ll email them and copy the invite link for you.
          </p>
          {lastInviteUrl ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#bfd4ff] bg-[#e8f1ff]/70 px-3 py-2">
              <p className="min-w-0 flex-1 truncate text-xs text-[#1d4ed8]">
                {lastInviteUrl}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 rounded-full border-[#93b4f5] bg-white"
                onClick={async () => {
                  const ok = await copyText(lastInviteUrl);
                  toast[ok ? "success" : "error"](
                    ok ? "Invite link copied" : "Couldn’t copy link"
                  );
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy again
              </Button>
            </div>
          ) : null}
        </form>
      ) : null}

      <ul className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-100">
        {sortedMembers.map((member) => {
          const isYou = member.user?.id === workspace.currentUserId;

          return (
            <li
              key={member.id}
              className="flex items-center justify-between gap-3 px-3.5 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                {member.user?.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={member.user.imageUrl}
                    alt=""
                    className="h-9 w-9 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-950 text-[11px] font-semibold text-white">
                    {initials(member.user?.name, member.user?.email)}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-950">
                    {member.user?.name || member.user?.email || "Member"}
                    {isYou ? (
                      <span className="ml-1.5 text-[11px] font-medium text-slate-400">
                        (you)
                      </span>
                    ) : null}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {member.user?.email}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                  <Shield className="h-3 w-3" />
                  {roleLabel(member.role)}
                </span>
                {workspace.canManage && member.role !== "OWNER" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-full border-rose-200 px-2.5 text-rose-700 hover:bg-rose-50"
                    disabled={pending || busyId === member.id}
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Remove ${member.user?.name || member.user?.email || "this member"} from the team?`
                        )
                      ) {
                        return;
                      }
                      runMemberAction(
                        member.id,
                        () => removeTeamMember({ kind, memberId: member.id }),
                        "Member removed"
                      );
                    }}
                  >
                    {busyId === member.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <UserMinus className="h-3.5 w-3.5" />
                    )}
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {workspace.canManage && workspace.invites?.length ? (
        <div className="mt-4">
          <p className="text-sm font-semibold text-slate-950">Pending invites</p>
          <ul className="mt-2 space-y-2">
            {workspace.invites.map((invite) => (
              <li
                key={invite.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-100 bg-amber-50/60 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate text-sm font-medium text-slate-900">
                    <Mail className="h-3.5 w-3.5 text-amber-700" />
                    {invite.email}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {roleLabel(invite.role)} · expires{" "}
                    {invite.expiresAt
                      ? new Date(invite.expiresAt).toLocaleDateString()
                      : "soon"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {invite.acceptUrl ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-full"
                      onClick={async () => {
                        const ok = await copyText(invite.acceptUrl);
                        if (ok) {
                          setLastInviteUrl(invite.acceptUrl);
                          toast.success("Invite link copied");
                        } else {
                          toast.error("Couldn’t copy link");
                        }
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy link
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-full"
                    disabled={pending || busyId === invite.id}
                    onClick={() =>
                      runMemberAction(
                        invite.id,
                        () => resendTeamInvite({ kind, inviteId: invite.id }),
                        "Invite resent — link copied"
                      )
                    }
                  >
                    Resend
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-full border-rose-200 text-rose-700 hover:bg-rose-50"
                    disabled={pending || busyId === invite.id}
                    onClick={() => {
                      if (!window.confirm(`Revoke invite for ${invite.email}?`)) {
                        return;
                      }
                      runMemberAction(
                        invite.id,
                        () => revokeTeamInvite({ kind, inviteId: invite.id }),
                        "Invite revoked"
                      );
                    }}
                  >
                    Revoke
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {workspace.myRole !== "OWNER" ? (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-full border-rose-200 text-rose-700 hover:bg-rose-50"
            disabled={pending}
            onClick={() => {
              if (!window.confirm("Leave this team? You’ll lose access until invited again.")) {
                return;
              }
              runMemberAction("leave", () => leaveTeam({ kind }), "You left the team");
            }}
          >
            Leave team
          </Button>
        </div>
      ) : null}
    </section>
  );
}
