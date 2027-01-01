"use client";

import { CloudOff } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
};

/**
 * Says so when the connection is gone, and sets up the page that is shown when opening one fails.
 * Changes aren't kept for later: someone else could have changed the same thing by then.
 */
export function Connection() {
  const isOnline = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    // Without it everything still works, apart from that page.
    navigator.serviceWorker?.register("/sw.js").catch(() => undefined);
  }, []);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-3 lg:bottom-5"
    >
      {!isOnline && (
        <p className="flex animate-pop items-center gap-2 rounded-panel glass-thick px-4 py-2 text-sm font-medium">
          <CloudOff className="size-4" aria-hidden />
          You&apos;re offline. Changes can&apos;t be saved.
        </p>
      )}
    </div>
  );
}
