"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/prisma";
import { checkUser } from "@/lib/checkUser";
import { sendTeamInviteEmail } from "@/lib/email";
import {
  TEAM_ROLE_LABELS,
  canManageTeam,
  ensureTeamForOwner,
  getActiveTeamMembership,
  inviteExpiresAt,
  inviteToken,
  loadTeamWorkspace,
  shapeTeamInvite,
} from "@/lib/team";

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.BETTER_AUTH_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");

function normalizeEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function revalidateTeamPaths(kind) {
  if (kind === "MEDIA_AGENCY") {
    revalidatePath("/media-agency/settings");
    revalidatePath("/media-agency");
  } else {
    revalidatePath("/client/settings");
    revalidatePath("/client");
  }
  revalidatePath("/invite");
}

async function requireTeamManager(kind) {
  const user = await checkUser();
  if (!user) throw new Error("Unauthorized");

  if (kind === "CLIENT" && user.role !== "CLIENT") {
    throw new Error("Only client accounts can manage this team");
  }
  if (kind === "MEDIA_AGENCY" && user.role !== "MEDIA_AGENCY") {
    throw new Error("Only media agency accounts can manage this team");
  }

  // Prefer an existing membership first (owner or invited admin).
  let membership = await getActiveTeamMembership(user.id, kind);
  if (membership?.team && canManageTeam(membership.role)) {
    return { user, team: membership.team, membership };
  }
  if (membership?.team && !canManageTeam(membership.role)) {
    throw new Error("Only owners and admins can manage team invites");
  }

  // No membership yet — only workspace owners can create the team.
  let teamName = user.companyName || user.name || "Team";
  if (kind === "MEDIA_AGENCY") {
    const agency = await db.mediaAgency.findUnique({
      where: { userId: user.id },
      select: { id: true, agencyName: true },
    });
    if (!agency) {
      throw new Error("Complete your media agency profile first");
    }
    teamName = agency.agencyName || teamName;
  }

  await ensureTeamForOwner(user, { kind, name: teamName });
  membership = await getActiveTeamMembership(user.id, kind);
  if (!membership?.team) throw new Error("Team not found");
  if (!canManageTeam(membership.role)) {
    throw new Error("Only owners and admins can manage team invites");
  }

  return { user, team: membership.team, membership };
}

export async function getTeamWorkspaceAction(kind) {
  try {
    const user = await checkUser();
    if (!user) return { success: false, error: "Unauthorized" };
    if (kind !== "CLIENT" && kind !== "MEDIA_AGENCY") {
      return { success: false, error: "Invalid team kind" };
    }
    if (kind === "CLIENT" && user.role !== "CLIENT") {
      return { success: false, error: "Unauthorized" };
    }
    if (kind === "MEDIA_AGENCY" && user.role !== "MEDIA_AGENCY") {
      return { success: false, error: "Unauthorized" };
    }

    const workspace = await loadTeamWorkspace(user, kind);
    if (!workspace) {
      return {
        success: false,
        error:
          kind === "MEDIA_AGENCY"
            ? "Complete your agency profile before inviting teammates"
            : "Unable to load team",
      };
    }
    return { success: true, workspace };
  } catch (error) {
    console.error("getTeamWorkspaceAction:", error);
    return { success: false, error: error.message || "Failed to load team" };
  }
}

export async function inviteTeamMember({ kind, email, role = "MEMBER" }) {
  try {
    const { user, team } = await requireTeamManager(kind);
    const inviteEmail = normalizeEmail(email);
    if (!inviteEmail || !inviteEmail.includes("@")) {
      return { success: false, error: "Enter a valid email address" };
    }
    if (inviteEmail === normalizeEmail(user.email)) {
      return { success: false, error: "You can’t invite yourself" };
    }

    const inviteRole = role === "ADMIN" ? "ADMIN" : "MEMBER";

    const existingUser = await db.user.findFirst({
      where: { email: { equals: inviteEmail, mode: "insensitive" } },
      select: { id: true, role: true, email: true, name: true },
    });

    if (existingUser) {
      if (
        existingUser.role &&
        existingUser.role !== "UNASSIGNED" &&
        existingUser.role !== kind
      ) {
        return {
          success: false,
          error: `That account is already a ${String(existingUser.role).toLowerCase().replace("_", " ")} on Payollar`,
        };
      }

      const existingMember = await db.teamMember.findUnique({
        where: {
          teamId_userId: { teamId: team.id, userId: existingUser.id },
        },
      });
      if (existingMember?.status === "ACTIVE") {
        return { success: false, error: "That person is already on your team" };
      }
    }

    const existingInvite = await db.teamInvite.findFirst({
      where: {
        teamId: team.id,
        status: "PENDING",
        email: { equals: inviteEmail, mode: "insensitive" },
      },
    });
    if (existingInvite && existingInvite.expiresAt > new Date()) {
      return {
        success: false,
        error: "An invite is already pending for that email",
      };
    }
    if (existingInvite) {
      await db.teamInvite.update({
        where: { id: existingInvite.id },
        data: { status: "EXPIRED" },
      });
    }

    const token = inviteToken();
    const invite = await db.teamInvite.create({
      data: {
        teamId: team.id,
        email: inviteEmail,
        role: inviteRole,
        token,
        invitedById: user.id,
        expiresAt: inviteExpiresAt(14),
        status: "PENDING",
      },
      include: {
        invitedBy: { select: { id: true, name: true, email: true } },
      },
    });

    const acceptUrl = `${APP_URL}/invite/${token}`;
    const emailed = await sendTeamInviteEmail({
      to: inviteEmail,
      inviterName: user.name || user.email,
      teamName: team.name,
      teamKind: kind,
      roleLabel: TEAM_ROLE_LABELS[inviteRole] || "Member",
      acceptUrl,
    });

    revalidateTeamPaths(kind);

    return {
      success: true,
      invite: shapeTeamInvite({ ...invite, token }),
      emailed: Boolean(emailed?.success),
      emailError: emailed?.success ? null : emailed?.error || null,
      // Always return so managers can copy/share the link if email is delayed.
      acceptUrl,
    };
  } catch (error) {
    console.error("inviteTeamMember:", error);
    return { success: false, error: error.message || "Failed to send invite" };
  }
}

export async function revokeTeamInvite({ kind, inviteId }) {
  try {
    const { team } = await requireTeamManager(kind);
    const invite = await db.teamInvite.findFirst({
      where: { id: inviteId, teamId: team.id, status: "PENDING" },
    });
    if (!invite) return { success: false, error: "Invite not found" };

    await db.teamInvite.update({
      where: { id: invite.id },
      data: { status: "REVOKED" },
    });
    revalidateTeamPaths(kind);
    return { success: true };
  } catch (error) {
    console.error("revokeTeamInvite:", error);
    return { success: false, error: error.message || "Failed to revoke invite" };
  }
}

export async function resendTeamInvite({ kind, inviteId }) {
  try {
    const { user, team } = await requireTeamManager(kind);
    const invite = await db.teamInvite.findFirst({
      where: { id: inviteId, teamId: team.id },
    });
    if (!invite) return { success: false, error: "Invite not found" };

    const token = inviteToken();
    const updated = await db.teamInvite.update({
      where: { id: invite.id },
      data: {
        token,
        status: "PENDING",
        expiresAt: inviteExpiresAt(14),
        invitedById: user.id,
      },
    });

    const acceptUrl = `${APP_URL}/invite/${token}`;
    const emailed = await sendTeamInviteEmail({
      to: updated.email,
      inviterName: user.name || user.email,
      teamName: team.name,
      teamKind: kind,
      roleLabel: TEAM_ROLE_LABELS[updated.role] || "Member",
      acceptUrl,
    });

    revalidateTeamPaths(kind);
    return {
      success: true,
      emailed: Boolean(emailed?.success),
      emailError: emailed?.success ? null : emailed?.error || null,
      acceptUrl,
    };
  } catch (error) {
    console.error("resendTeamInvite:", error);
    return { success: false, error: error.message || "Failed to resend invite" };
  }
}

export async function removeTeamMember({ kind, memberId }) {
  try {
    const { user, team, membership } = await requireTeamManager(kind);
    const member = await db.teamMember.findFirst({
      where: { id: memberId, teamId: team.id, status: "ACTIVE" },
      include: { user: { select: { id: true, email: true } } },
    });
    if (!member) return { success: false, error: "Member not found" };
    if (member.role === "OWNER" || member.userId === team.ownerUserId) {
      return { success: false, error: "You can’t remove the team owner" };
    }
    if (member.userId === user.id) {
      return { success: false, error: "Use leave team to remove yourself" };
    }
    if (membership.role === "ADMIN" && member.role === "ADMIN") {
      return { success: false, error: "Admins can’t remove other admins" };
    }

    await db.teamMember.update({
      where: { id: member.id },
      data: { status: "LEFT" },
    });
    revalidateTeamPaths(kind);
    return { success: true };
  } catch (error) {
    console.error("removeTeamMember:", error);
    return { success: false, error: error.message || "Failed to remove member" };
  }
}

export async function leaveTeam({ kind }) {
  try {
    const user = await checkUser();
    if (!user) return { success: false, error: "Unauthorized" };
    const membership = await getActiveTeamMembership(user.id, kind);
    if (!membership) return { success: false, error: "You’re not on a team" };
    if (membership.role === "OWNER") {
      return {
        success: false,
        error: "Owners can’t leave — transfer ownership or remove members instead",
      };
    }
    await db.teamMember.update({
      where: { id: membership.id },
      data: { status: "LEFT" },
    });
    revalidateTeamPaths(kind);
    return { success: true };
  } catch (error) {
    console.error("leaveTeam:", error);
    return { success: false, error: error.message || "Failed to leave team" };
  }
}

export async function getTeamInviteByToken(token) {
  try {
    const value = String(token || "").trim();
    if (!value) return { success: false, error: "Invalid invite" };

    const invite = await db.teamInvite.findUnique({
      where: { token: value },
      include: {
        team: {
          select: {
            id: true,
            name: true,
            kind: true,
            ownerUserId: true,
            owner: {
              select: { id: true, name: true, email: true, companyName: true },
            },
          },
        },
        invitedBy: { select: { id: true, name: true, email: true } },
      },
    });
    if (!invite) return { success: false, error: "Invite not found" };

    let status = invite.status;
    if (status === "PENDING" && invite.expiresAt < new Date()) {
      status = "EXPIRED";
      await db.teamInvite.update({
        where: { id: invite.id },
        data: { status: "EXPIRED" },
      });
    }

    return {
      success: true,
      invite: {
        id: invite.id,
        email: invite.email,
        role: invite.role,
        status,
        expiresAt: invite.expiresAt.toISOString(),
        team: {
          id: invite.team.id,
          name: invite.team.name,
          kind: invite.team.kind,
        },
        invitedBy: invite.invitedBy,
        owner: invite.team.owner,
      },
    };
  } catch (error) {
    console.error("getTeamInviteByToken:", error);
    return { success: false, error: error.message || "Failed to load invite" };
  }
}

export async function acceptTeamInvite(token) {
  try {
    const user = await checkUser();
    if (!user) return { success: false, error: "Sign in to accept this invite" };

    const value = String(token || "").trim();
    const invite = await db.teamInvite.findUnique({
      where: { token: value },
      include: { team: true },
    });
    if (!invite) return { success: false, error: "Invite not found" };
    if (invite.status !== "PENDING") {
      return { success: false, error: "This invite is no longer valid" };
    }
    if (invite.expiresAt < new Date()) {
      await db.teamInvite.update({
        where: { id: invite.id },
        data: { status: "EXPIRED" },
      });
      return { success: false, error: "This invite has expired" };
    }

    if (normalizeEmail(user.email) !== normalizeEmail(invite.email)) {
      return {
        success: false,
        error: `Sign in as ${invite.email} to accept this invite`,
      };
    }

    const expectedRole =
      invite.team.kind === "MEDIA_AGENCY" ? "MEDIA_AGENCY" : "CLIENT";
    if (user.role === "UNASSIGNED" || !user.role) {
      await db.user.update({
        where: { id: user.id },
        data: {
          role: expectedRole,
          ...(expectedRole === "CLIENT" && invite.team.name
            ? { companyName: invite.team.name }
            : {}),
        },
      });
    } else if (user.role !== expectedRole) {
      return {
        success: false,
        error: `This invite is for a ${expectedRole === "MEDIA_AGENCY" ? "media agency" : "client"} account`,
      };
    }

    const existing = await db.teamMember.findUnique({
      where: {
        teamId_userId: { teamId: invite.teamId, userId: user.id },
      },
    });

    if (existing) {
      await db.teamMember.update({
        where: { id: existing.id },
        data: {
          status: "ACTIVE",
          role: invite.role === "ADMIN" ? "ADMIN" : "MEMBER",
          joinedAt: new Date(),
        },
      });
    } else {
      await db.teamMember.create({
        data: {
          teamId: invite.teamId,
          userId: user.id,
          role: invite.role === "ADMIN" ? "ADMIN" : "MEMBER",
          status: "ACTIVE",
        },
      });
    }

    await db.teamInvite.update({
      where: { id: invite.id },
      data: { status: "ACCEPTED", acceptedAt: new Date() },
    });

    revalidateTeamPaths(invite.team.kind);

    return {
      success: true,
      redirectTo:
        invite.team.kind === "MEDIA_AGENCY" ? "/media-agency" : "/client",
    };
  } catch (error) {
    console.error("acceptTeamInvite:", error);
    return { success: false, error: error.message || "Failed to accept invite" };
  }
}
