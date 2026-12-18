import { checkUser } from "@/lib/checkUser";
import { redirect } from "next/navigation";
import { MediaAgencyPageShell } from "../_components/media-agency-page-shell";
import { MediaAgencySettingsForm } from "./_components/media-agency-settings-form";
import { CompleteAgencyProfile } from "../_components/complete-agency-profile";
import { isMediaAgencyAdminEmail } from "@/lib/media-agency-type";
import { getMediaAgencyForUser } from "@/lib/team";
import { ensureMediaAgencyUsername } from "@/actions/media-agency-username";

export const dynamic = "force-dynamic";

export default async function MediaAgencySettingsPage() {
  const user = await checkUser();

  if (!user || user.role !== "MEDIA_AGENCY") {
    redirect("/");
  }

  let mediaAgency = await getMediaAgencyForUser(user.id);

  if (!mediaAgency) {
    return (
      <CompleteAgencyProfile
        defaultEmail={user.email || ""}
        defaultContactName={user.name || ""}
      />
    );
  }

  // Claim payollar.com/{username} from agency name when missing
  if (!mediaAgency.username) {
    const ensured = await ensureMediaAgencyUsername();
    if (ensured?.username) {
      mediaAgency = { ...mediaAgency, username: ensured.username };
    }
  }

  const isMediaAdmin =
    isMediaAgencyAdminEmail(user.email) ||
    isMediaAgencyAdminEmail(mediaAgency.email);

  return (
    <MediaAgencyPageShell
      eyebrow="Media"
      title="Settings"
      description="Update your profile, contact details, and how clients see your media house."
    >
      <MediaAgencySettingsForm
        agency={mediaAgency}
        isMediaAdmin={isMediaAdmin}
      />
    </MediaAgencyPageShell>
  );
}
