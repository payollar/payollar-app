import { notFound } from "next/navigation";
import { getDoctorById, getAvailableTimeSlots } from "@/actions/appointments";
import { recordCreatorProfileView } from "@/actions/profile-views";
import { resolveCreatorUsername } from "@/actions/creator-username";
import { resolveMediaAgencyUsername } from "@/actions/media-agency-username";
import { DoctorProfile } from "@/app/(main)/talents/[specialty]/[id]/_components/doctor-profile";
import { MediaAgencyPublicProfile } from "@/app/(main)/media-agencies/_components/media-agency-public-profile";
import { RESERVED_USERNAMES } from "@/lib/creator-profile-url";
import { db } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function toClientProps(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeHandle(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "");
}

export async function generateMetadata({ params }) {
  const { username: raw } = await params;
  const username = normalizeHandle(raw);
  if (!username || RESERVED_USERNAMES.has(username)) {
    return { title: "Payollar" };
  }

  try {
    const creatorId = await resolveCreatorUsername(username);
    if (creatorId) {
      const { doctor } = await getDoctorById(creatorId);
      if (doctor) {
        return {
          title: `${doctor.name} - Creator Profile`,
          description: `Book a session with ${doctor.name}, ${
            doctor.specialty || "creator"
          }.`,
        };
      }
    }

    const agencyId = await resolveMediaAgencyUsername(username);
    if (agencyId) {
      const agency = await db.mediaAgency.findUnique({
        where: { id: agencyId },
        select: { agencyName: true, description: true },
      });
      if (agency) {
        return {
          title: `${agency.agencyName} - Payollar`,
          description:
            agency.description ||
            `Stations and rate cards from ${agency.agencyName}`,
        };
      }
    }
  } catch {
    /* fall through */
  }

  return { title: "Profile | Payollar" };
}

export default async function PublicUsernamePage({ params }) {
  const { username: raw } = await params;
  const username = normalizeHandle(raw);
  if (!username || RESERVED_USERNAMES.has(username)) notFound();

  const creatorId = await resolveCreatorUsername(username);
  if (creatorId) {
    const [doctorData, slotsData] = await Promise.allSettled([
      getDoctorById(creatorId),
      getAvailableTimeSlots(creatorId).catch(() => ({ days: [] })),
    ]);

    const doctor =
      doctorData.status === "fulfilled" ? doctorData.value?.doctor : null;
    const availableDays =
      slotsData.status === "fulfilled" ? slotsData.value?.days || [] : [];

    if (!doctor) notFound();

    await recordCreatorProfileView(doctor.id).catch(() => null);

    return (
      <DoctorProfile
        doctor={toClientProps(doctor)}
        availableDays={toClientProps(availableDays)}
      />
    );
  }

  const agencyId = await resolveMediaAgencyUsername(username);
  if (agencyId) {
    return <MediaAgencyPublicProfile agencyId={agencyId} />;
  }

  notFound();
}
