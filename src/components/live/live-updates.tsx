"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef } from "react";
import { LIVE_AREAS, type LiveArea, readArea, showsArea } from "@/lib/live/pages";

interface LiveUpdatesProps {
  householdId: string;
  /** Only people who may see what things cost hear that money changed. The database checks it too. */
  canSeeMoney: boolean;
  url: string;
  publishableKey: string;
}

/** Long enough for a burst of changes, such as putting a whole receipt away, to become one. */
const PAUSE_MS = 600;
/** After this long in the background, a page is loaded again when someone comes back to it. */
const AWAY_MS = 60_000;

/**
 * Loads the page again when someone else in the household changes what is on it. Messages say
 * only which part changed. Without a connection everything still works, just not by itself.
 */
export function LiveUpdates({ householdId, canSeeMoney, url, publishableKey }: LiveUpdatesProps) {
  const router = useRouter();
  const pathname = usePathname();
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);

  const onChange = useEffectEvent((area: LiveArea) => {
    if (document.hidden || !showsArea(pathname, area)) return;
    clearTimeout(waiting.current);
    waiting.current = setTimeout(() => router.refresh(), PAUSE_MS);
  });
  const onReturn = useEffectEvent(() => {
    if (LIVE_AREAS.some((area) => showsArea(pathname, area))) router.refresh();
  });

  useEffect(() => {
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) onReturn();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    let isOver = false;
    let stop: (() => void) | undefined;
    void (async () => {
      const { RealtimeClient } = await import("@supabase/supabase-js");
      if (isOver) return;
      const client = new RealtimeClient(`${url.replace(/^http/, "ws")}/realtime/v1`, {
        params: { apikey: publishableKey },
        accessToken: tokenReader(),
      });
      stop = () => {
        void client.removeAllChannels();
        void client.disconnect();
      };
      const topics = [`household:${householdId}`, ...(canSeeMoney ? [`household:${householdId}:money`] : [])];
      try {
        await client.setAuth();
      } catch {
        return;
      }
      if (isOver) return;
      for (const topic of topics) {
        client
          .channel(topic, { config: { private: true } })
          .on("broadcast", { event: "changed" }, ({ payload }) => {
            const area = readArea(payload);
            if (area) onChange(area);
          })
          .subscribe();
      }
    })();
    return () => {
      isOver = true;
      stop?.();
    };
  }, [householdId, canSeeMoney, url, publishableKey]);

  return null;
}

/** Asks for a token only when the last one is about to end. */
function tokenReader() {
  let known: { token: string; expiresAt: number } | undefined;
  return async (): Promise<string | null> => {
    if (known && known.expiresAt - Date.now() / 1000 > 90) return known.token;
    const response = await fetch("/live-token", { cache: "no-store" });
    if (!response.ok || response.redirected) return null;
    known = (await response.json()) as { token: string; expiresAt: number };
    return known.token;
  };
}
