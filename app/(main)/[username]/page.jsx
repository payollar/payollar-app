import { notFound } from "next/navigation";
import { getDoctorById, getAvailableTimeSlots } from "@/actions/appointments";
import { recordCreatorProfileView } from "@/actions/profile-views";
import { resolveCreatorUsername } from "@/actions/creator-username";
import { DoctorProfile } from "@/app/(main)/talents/[specialty]/[id]/_components/doctor-profile";

export const dynamic = "force-dynamic";

function toClientProps(value) {
  return JSON.parse(JSON.stringify(value));
}

export async function generateMetadata({ params }) {
  const { username } = await params;
  try {
    const id = await resolveCreatorUsername(username);
    if (!id) return { title: "Creator Profile | Payollar" };
    const { doctor } = await getDoctorById(id);
    if (!doctor) return { title: "Creator Profile | Payollar" };
    return {
      title: `${doctor.name} - Creator Profile`,
      description: `Book a session with ${doctor.name}, ${doctor.specialty || "creator"}.`,
    };
  } catch {
    return { title: "Creator Profile | Payollar" };
  }
}

export default async function CreatorUsernamePage({ params }) {
  const { username } = await params;

  const id = await resolveCreatorUsername(username);
  if (!id) notFound();

  const [doctorData, slotsData] = await Promise.allSettled([
    getDoctorById(id),
    getAvailableTimeSlots(id).catch(() => ({ days: [] })),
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
