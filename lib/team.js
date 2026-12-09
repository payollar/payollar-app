import { randomBytes } from "crypto";
import { db } from "@/lib/prisma";

export const TEAM_ROLE_LABELS = {
  OWNER: "Owner",
  ADMIN: "Admin",
  MEMBER: "Member",
};

export function canManageTeam(role) {
  return role === "OWNER" || role === "ADMIN";
}

export function inviteToken() {
  return randomBytes(24).toString("hex");
}

export function inviteExpiresAt(days = 14) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

export function shapeTeamMember(row) {
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    status: row.status,
    joinedAt: row.joinedAt?.toISOString?.() || row.joinedAt || null,
    user: row.user
      ? {
          id: row.user.id,
          name: row.user.name,
          email: row.user.email,
          imageUrl: row.user.imageUrl,
        }
      : null,
  };
}

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.BETTER_AUTH_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");

export function shapeTeamInvite(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    status: row.status,
    expiresAt: row.expiresAt?.toISOString?.() || row.expiresAt || null,
    createdAt: row.createdAt?.toISOString?.() || row.createdAt || null,
    // Managers already have access; expose link for copy/share.
    acceptUrl: row.token ? `${APP_URL}/invite/${row.token}` : null,
    invitedBy: row.invitedBy
      ? {
          id: row.invitedBy.id,
          name: row.invitedBy.name,
          email: row.invitedBy.email,
        }
      : null,
  };
}

/**
 * Ensure the signed-in owner has a Team row (and OWNER membership).
 */
export async function ensureTeamForOwner(user, { kind, name }) {
  if (!user?.id) throw new Error("Unauthorized");
  if (kind !== "CLIENT" && kind !== "MEDIA_AGENCY") {
    throw new Error("Invalid team kind");
  }

  let team = await db.team.findUnique({
    where: {
      ownerUserId_kind: {
        ownerUserId: user.id,
        kind,
      },
    },
  });

  if (!team) {
    team = await db.team.create({
      data: {
        kind,
        name: name || user.companyName || user.name || "Team",
        ownerUserId: user.id,
        members: {
          create: {
            userId: user.id,
            role: "OWNER",
            status: "ACTIVE",
          },
        },
      },
    });
  } else {
    const ownerMembership = await db.teamMember.findUnique({
      where: {
        teamId_userId: { teamId: team.id, userId: user.id },
      },
    });
    if (!ownerMembership) {
      await db.teamMember.create({
        data: {
          teamId: team.id,
          userId: user.id,
          role: "OWNER",
          status: "ACTIVE",
        },
      });
    } else if (ownerMembership.status !== "ACTIVE" || ownerMembership.role !== "OWNER") {
      await db.teamMember.update({
        where: { id: ownerMembership.id },
        data: { status: "ACTIVE", role: "OWNER" },
      });
    }

    if (name && name !== team.name) {
      team = await db.team.update({
        where: { id: team.id },
        data: { name },
      });
    }
  }

  return team;
}

/**
 * Active membership for a user on a specific team kind (as owner or member).
 */
export async function getActiveTeamMembership(userId, kind) {
  if (!userId || !kind) return null;
  return db.teamMember.findFirst({
    where: {
      userId,
      status: "ACTIVE",
      team: { kind },
    },
    include: {
      team: {
        include: {
          owner: {
            select: {
              id: true,
              name: true,
              email: true,
              companyName: true,
              imageUrl: true,
            },
          },
        },
      },
    },
    orderBy: { joinedAt: "asc" },
  });
}

/**
 * Resolve the media agency the user can operate — owned or via team membership.
 */
export async function getMediaAgencyForUser(userId, select) {
  if (!userId) return null;

  const owned = await db.mediaAgency.findUnique({
    where: { userId },
    ...(select ? { select } : {}),
  });
  if (owned) return owned;

  const membership = await getActiveTeamMembership(userId, "MEDIA_AGENCY");
  if (!membership?.team?.ownerUserId) return null;

  return db.mediaAgency.findUnique({
    where: { userId: membership.team.ownerUserId },
    ...(select ? { select } : {}),
  });
}

/**
 * Resolve the client owner user id for shared client workspace access.
 */
export async function getClientOwnerUserId(userId) {
  if (!userId) return null;
  const membership = await getActiveTeamMembership(userId, "CLIENT");
  if (!membership) return userId;
  return membership.team.ownerUserId || userId;
}

export async function loadTeamWorkspace(user, kind) {
  if (!user?.id) return null;

  let membership = await getActiveTeamMembership(user.id, kind);
  let team = membership?.team || null;

  // Owners without a team yet: create on demand.
  const isOwnerRole =
    (kind === "CLIENT" && user.role === "CLIENT") ||
    (kind === "MEDIA_AGENCY" && user.role === "MEDIA_AGENCY");

  if (!team && isOwnerRole) {
    let teamName = user.companyName || user.name || "Team";
    if (kind === "MEDIA_AGENCY") {
      const agency = await db.mediaAgency.findUnique({
        where: { userId: user.id },
        select: { agencyName: true },
      });
      // Invited media users get MEDIA_AGENCY role without owning an agency —
      // don't invent a personal team for them.
      if (!agency) return null;
      teamName = agency.agencyName || teamName;
    }
    team = await ensureTeamForOwner(user, { kind, name: teamName });
    membership = await db.teamMember.findUnique({
      where: { teamId_userId: { teamId: team.id, userId: user.id } },
      include: {
        team: {
          include: {
            owner: {
              select: {
                id: true,
                name: true,
                email: true,
                companyName: true,
                imageUrl: true,
              },
            },
          },
        },
      },
    });
    team = membership?.team || team;
  }

  if (!team) return null;

  const [members, invites] = await Promise.all([
    db.teamMember.findMany({
      where: { teamId: team.id, status: "ACTIVE" },
      include: {
        user: {
          select: { id: true, name: true, email: true, imageUrl: true },
        },
      },
      orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
    }),
    canManageTeam(membership?.role)
      ? db.teamInvite.findMany({
          where: { teamId: team.id, status: "PENDING" },
          include: {
            invitedBy: {
              select: { id: true, name: true, email: true },
            },
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
  ]);

  return {
    team: {
      id: team.id,
      kind: team.kind,
      name: team.name,
      ownerUserId: team.ownerUserId,
    },
    currentUserId: user.id,
    myRole: membership?.role || "MEMBER",
    canManage: canManageTeam(membership?.role),
    members: members.map(shapeTeamMember),
    invites: invites.map(shapeTeamInvite),
  };
}
