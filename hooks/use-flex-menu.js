"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "payollar-flex-menu";

/**
 * Keeps the Flex menu item visible on every page in the dashboard.
 * Some screens mount the sidebar without the server flag, so the flag is
 * read from the API and remembered for the rest of the session.
 */
export function useFlexMenuEnabled(initial = false) {
  const [enabled, setEnabled] = useState(Boolean(initial));

  useEffect(() => {
    let cancelled = false;
    const cached = window.sessionStorage.getItem(STORAGE_KEY) === "1";
    if (initial || cached) setEnabled(true);

    fetch("/api/flex/config")
      .then((response) => response.json())
      .then((data) => {
        if (cancelled) return;
        const on = Boolean(data?.enabled);
        setEnabled(on);
        if (on) window.sessionStorage.setItem(STORAGE_KEY, "1");
        else window.sessionStorage.removeItem(STORAGE_KEY);
      })
      .catch(() => {
        if (!cancelled && (initial || cached)) setEnabled(true);
      });

    return () => {
      cancelled = true;
    };
  }, [initial]);

  return enabled;
}
