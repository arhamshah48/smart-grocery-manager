"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef } from "react";
import { checkAlerts } from "@/lib/prices/check-alerts";

const HOUR_MS = 3_600_000;

/**
 * Looks at watched prices when someone opens the app or comes back to it. The server decides
 * whether any are due, which is once a day. A failure waits for the next time.
 */
export function PriceWatch() {
  const router = useRouter();
  const pathname = usePathname();
  const lastAsked = useRef(0);

  const look = useEffectEvent(async () => {
    if (document.hidden || Date.now() - lastAsked.current < HOUR_MS) return;
    lastAsked.current = Date.now();
    try {
      const { checked, dropped } = await checkAlerts();
      if (dropped > 0 || (checked > 0 && pathname === "/shopping/price-alerts")) router.refresh();
    } catch {
      // Nobody asked for this, so there is nobody to tell.
    }
  });

  useEffect(() => {
    void look();
    const onVisibility = () => void look();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  return null;
}
