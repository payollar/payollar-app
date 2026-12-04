import { LandingNavbar } from "@/components/landing/landing-navbar";

export const metadata = {
  title: "Creator Profile - Payollar",
  description: "View and book a session with this creator",
};

export default function UsernameProfileLayout({ children }) {
  return (
    <div className="relative min-h-dvh w-full bg-[#f5f6fb] text-slate-900">
      <LandingNavbar />
      <div className="relative z-10 w-full pt-[5.25rem] md:pt-28">{children}</div>
    </div>
  );
}
