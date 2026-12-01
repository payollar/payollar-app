import { LandingNavbar } from "@/components/landing/landing-navbar";

export const metadata = {
  title: "Events - Payollar",
  description:
    "Sponsor and partner with events. Brands, media houses and creators find events to back and organizers find partners.",
};

export default function EventsLayout({ children }) {
  return (
    <div className="relative min-h-dvh w-full bg-[#f4f6fb] text-slate-900">
      <LandingNavbar />
      <div className="relative z-10 w-full pt-[5.25rem] md:pt-28">{children}</div>
    </div>
  );
}
