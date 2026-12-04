import { LandingNavbar } from "@/components/landing/landing-navbar";

export const metadata = {
  title: "Creator Affiliate - Payollar",
  description:
    "Earn credits for every creator and client you bring to Payollar. 50 credits per verified creator referral, 40 per client who posts a campaign.",
};

export default function AffiliateLayout({ children }) {
  return (
    <div className="relative min-h-dvh w-full bg-[#f4f6fb] text-slate-900">
      <LandingNavbar />
      <div className="relative z-10 w-full pt-[5.25rem] md:pt-28">{children}</div>
    </div>
  );
}
