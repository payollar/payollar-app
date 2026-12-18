import { redirect } from "next/navigation";
import { db } from "@/lib/prisma";
import {
  loadMediaAgencyPublicProfile,
  MediaAgencyPublicProfileView,
} from "../_components/media-agency-public-profile";
import { notFound } from "next/navigation";

export async function generateMetadata({ params }) {
  const { agencyId } = await params;
  const agency = await db.mediaAgency.findUnique({
    where: { id: agencyId },
    select: { agencyName: true, description: true, username: true },
  });
  if (!agency) return { title: "Media profile - Payollar" };
  return {
    title: `${agency.agencyName} - Payollar`,
    description:
      agency.description ||
      `Stations and rate cards from ${agency.agencyName}`,
  };
}

export default async function MediaAgencyProfilePage({ params }) {
  const { agencyId } = await params;

  // Prefer vanity URL when the media house has claimed a handle
  const agency = await db.mediaAgency.findUnique({
    where: { id: agencyId },
    select: { id: true, username: true },
  });
  if (!agency) notFound();
  if (agency.username) {
    redirect(`/${agency.username}`);
  }

  const data = await loadMediaAgencyPublicProfile(agencyId);
  if (!data) notFound();
  return <MediaAgencyPublicProfileView {...data} />;
}
