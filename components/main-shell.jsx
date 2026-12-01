"use client";

import { usePathname } from "next/navigation";
import { RESERVED_USERNAMES } from "@/lib/creator-profile-url";

/** payollar.com/{username} creator profiles are full-bleed like /talents. */
function isCreatorHandlePath(pathname) {
  const segment = pathname.replace(/^\//, "").replace(/\/$/, "");
  return /^[a-z0-9][a-z0-9_]*$/.test(segment) && !RESERVED_USERNAMES.has(segment);
}

/**
 * Route-aware page shell. Prefer client pathname over middleware x-pathname,
 * which is not always readable from server layouts when set only on the response.
 */
export function MainShell({ children }) {
  const pathname = usePathname() || "";

  const isFullBleed =
    pathname.startsWith("/talents") ||
    pathname.startsWith("/campaigns") ||
    pathname.startsWith("/events") ||
    pathname.startsWith("/onboarding") ||
    pathname.startsWith("/messages") ||
    pathname.startsWith("/creator") ||
    pathname.startsWith("/client") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/media-agency") ||
    pathname.startsWith("/products") ||
    pathname.startsWith("/rate-cards") ||
    pathname.startsWith("/media") ||
    pathname.startsWith("/services") ||
    pathname.startsWith("/help") ||
    pathname.startsWith("/contact-support") ||
    pathname.startsWith("/clip") ||
    pathname.startsWith("/academy") ||
    isCreatorHandlePath(pathname);

  return (
    <div className={isFullBleed ? "w-full" : "container mx-auto my-20"}>
      {children}
    </div>
  );
}
