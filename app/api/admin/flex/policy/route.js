import { NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { requireFlexAdmin } from "@/lib/flex/admin-guard";
import { ensureDefaultFlexPolicy } from "@/lib/flex/policy";
import { normalizePolicyEdit, presentPolicy } from "@/lib/flex/policy-edit";

export async function GET() {
  const admin = await requireFlexAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const policy = await ensureDefaultFlexPolicy();
  return NextResponse.json({ policy: presentPolicy(policy) });
}

export async function POST(request) {
  try {
    const admin = await requireFlexAdmin();
    if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const current = await ensureDefaultFlexPolicy();
    const edited = normalizePolicyEdit(current, await request.json());
    const saved = await db.flexPolicy.update({
      where: { id: current.id },
      data: edited,
    });
    await db.flexAuditLog.create({
      data: {
        actorId: admin.userId,
        action: "POLICY_UPDATE",
        meta: {
          verifiedClientDepositBps: edited.verifiedClientDepositBps,
          adminFeeBps: edited.adminFeeBps,
        },
      },
    });
    return NextResponse.json({ policy: presentPolicy(saved) });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Could not save the policy" }, { status: 400 });
  }
}
