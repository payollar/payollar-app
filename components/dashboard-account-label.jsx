"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

function roleMeta(user) {
  const role = user?.role;
  if (role === "CLIENT") {
    return {
      label: "Client",
      name: user.companyName || user.name || "Client",
      href: "/client/settings",
    };
  }
  if (role === "CREATOR") {
    return {
      label: "Talent",
      name: user.name || user.username || "Talent",
      href: "/creator/profile",
    };
  }
  if (role === "MEDIA_AGENCY") {
    return {
      label: "Media",
      name: user.agencyName || user.name || "Media agency",
      href: "/media-agency/settings",
    };
  }
  if (role === "ADMIN") {
    return {
      label: "Admin",
      name: user.name || "Admin",
      href: "/admin",
    };
  }
  return {
    label: "Account",
    name: user?.name || user?.email || "Account",
    href: "/",
  };
}

function initials(name) {
  return String(name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function DashboardAccountLabel({ className }) {
  const pathname = usePathname();
  const [user, setUser] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/check-session", {
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json();
      setUser(data?.user || null);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, pathname]);

  if (!user) return null;

  const meta = roleMeta(user);
  const image = user.image || user.imageUrl || null;

  return (
    <Link
      href={meta.href}
      className={cn(
        "group flex min-w-0 max-w-[12rem] items-center gap-2 rounded-full py-1 pl-1 pr-2.5 transition hover:bg-slate-50 sm:max-w-[16rem]",
        className
      )}
      title={`${meta.name} · ${meta.label}`}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt=""
          className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
        />
      ) : (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-950 text-[10px] font-semibold text-white">
          {initials(meta.name)}
        </span>
      )}
      <span className="min-w-0 text-left">
        <span className="block truncate text-[11px] font-semibold leading-tight text-slate-950 sm:text-xs">
          {meta.name}
        </span>
        <span className="block truncate text-[10px] leading-tight text-slate-500">
          {meta.label}
        </span>
      </span>
    </Link>
  );
}
