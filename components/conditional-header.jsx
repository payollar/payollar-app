"use client";

import { usePathname } from "next/navigation";
import Header from "@/components/header";

export default function ConditionalHeader() {
  const pathname = usePathname();
  if (
    pathname === "/" ||
    pathname?.startsWith("/media") ||
    pathname?.startsWith("/onboarding") ||
    pathname?.startsWith("/talents") ||
    pathname?.startsWith("/services") ||
    pathname?.startsWith("/chat") ||
    pathname?.startsWith("/messages") ||
    pathname?.startsWith("/campaigns") ||
    pathname?.startsWith("/events") ||
    pathname?.startsWith("/products") ||
    pathname?.startsWith("/rate-cards") ||
    pathname?.startsWith("/help") ||
    pathname?.startsWith("/contact-support") ||
    pathname?.startsWith("/privacy") ||
    pathname?.startsWith("/terms") ||
    pathname?.startsWith("/creator") ||
    pathname?.startsWith("/client") ||
    pathname?.startsWith("/admin") ||
    pathname?.startsWith("/media-agency") ||
    pathname?.startsWith("/sign-in") ||
    pathname?.startsWith("/sign-up") ||
    pathname?.startsWith("/verify-email") ||
    pathname?.startsWith("/forgot-password") ||
    pathname?.startsWith("/reset-password") ||
    pathname?.startsWith("/clip") ||
    pathname?.startsWith("/academy")
  )
    return null;
  return <Header />;
}
