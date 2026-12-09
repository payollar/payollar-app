import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Keep in sync with AFFILIATE_COOKIE / AFFILIATE_COOKIE_MAX_AGE in lib/affiliate.js
// (middleware runs on the edge and can't import the server lib cleanly).
const AFFILIATE_COOKIE = "payollar_ref";
const AFFILIATE_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function captureReferralCookie(req, response) {
  if (req.nextUrl.pathname.startsWith("/api/")) return response;
  const ref = req.nextUrl.searchParams.get("ref");
  if (!ref) return response;
  const code = String(ref).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (code.length < 4 || code.length > 20) return response;
  // Last click wins; the server only attaches it once, after onboarding.
  response.cookies.set(AFFILIATE_COOKIE, code, {
    maxAge: AFFILIATE_COOKIE_MAX_AGE,
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}

const isProtectedRoute = (pathname) => {
  const protectedPaths = [
    "/talents",
    "/onboarding",
    "/creator",
    "/client",
    "/admin",
    "/media-agency",
    "/video-call",
    "/appointments",
    "/messages",
    "/campaigns",
    "/brands",
    "/media",
    "/products",
  ];

  return protectedPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
};

const isPublicRoute = (pathname) => {
  const publicPaths = [
    "/sign-in",
    "/sign-up",
    "/media-agency/sign-in",
    "/media-agency/sign-up",
    "/forgot-password",
    "/reset-password",
    "/invite",
    "/verify-email",
    "/api/webhooks",
    "/api/auth", // All Better Auth routes including /api/auth/check-session
    "/api/mcp",
    "/.well-known",
  ];
  
  return publicPaths.some(path => pathname.startsWith(path));
};

function withPathname(req, response) {
  const pathname = req.nextUrl.pathname;
  response.headers.set("x-pathname", pathname);
  return response;
}

function nextWithPathname(req) {
  const pathname = req.nextUrl.pathname;
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-pathname", pathname);
  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("x-pathname", pathname);
  return response;
}

export async function middleware(req) {
  const pathname = req.nextUrl.pathname;

  // Marketing pages: visible signed in or out, without the auth-page redirect.
  if (
    pathname === "/" ||
    pathname === "/clip" ||
    pathname.startsWith("/clip/") ||
    pathname === "/academy" ||
    pathname.startsWith("/academy/") ||
    pathname === "/privacy" ||
    pathname === "/terms" ||
    pathname === "/pricing" ||
    pathname === "/help" ||
    pathname === "/contact-support"
  ) {
    return captureReferralCookie(req, nextWithPathname(req));
  }

  // Allow public routes without authentication
  if (isPublicRoute(pathname)) {
    // For API routes, always allow them through without redirects
    if (pathname.startsWith("/api/")) {
      return captureReferralCookie(req, nextWithPathname(req));
    }

    // For non-API public routes, check if user is already authenticated
    const sessionCookie = getSessionCookie(req);
    if (sessionCookie) {
      // Keep invite + verify pages reachable while signed in.
      if (pathname.startsWith("/invite") || pathname.startsWith("/verify-email")) {
        return captureReferralCookie(req, nextWithPathname(req));
      }

      // Honor redirect_url after auth when already signed in (e.g. team invites).
      const redirectUrl = req.nextUrl.searchParams.get("redirect_url");
      if (
        redirectUrl &&
        redirectUrl.startsWith("/") &&
        !redirectUrl.startsWith("//")
      ) {
        return captureReferralCookie(
          req,
          withPathname(req, NextResponse.redirect(new URL(redirectUrl, req.url)))
        );
      }

      // Media agency auth pages should land in the agency dashboard, not home.
      if (
        pathname.startsWith("/media-agency/sign-in") ||
        pathname.startsWith("/media-agency/sign-up")
      ) {
        return captureReferralCookie(
          req,
          withPathname(
            req,
            NextResponse.redirect(new URL("/media-agency", req.url))
          )
        );
      }
      // If user is already signed in, redirect based on their role
      // We'll let the client-side handle the role check for better UX
      // For now, redirect to home - the app will handle role-based routing
      return captureReferralCookie(req, withPathname(req, NextResponse.redirect(new URL("/", req.url))));
    }
    return captureReferralCookie(req, nextWithPathname(req));
  }

  // Check Better Auth session cookie (Edge Runtime compatible)
  // Note: This only checks for cookie existence, not validation
  // Full validation happens in server components/actions
  const sessionCookie = getSessionCookie(req);
  const isAuthenticated = !!sessionCookie;

  // Redirect unauthenticated users to sign-in for protected routes
  if (!isAuthenticated && isProtectedRoute(pathname)) {
    const isMediaAgencyRoute =
      pathname === "/media-agency" || pathname.startsWith("/media-agency/");
    const signInUrl = new URL(
      isMediaAgencyRoute ? "/media-agency/sign-in" : "/sign-in",
      req.url
    );
    signInUrl.searchParams.set("redirect_url", pathname);
    return captureReferralCookie(req, withPathname(req, NextResponse.redirect(signInUrl)));
  }

  return captureReferralCookie(req, nextWithPathname(req));
}

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
