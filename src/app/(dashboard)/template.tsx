import type { ReactNode } from "react";

/** Starts again for every module, unlike the layout, so each page settles into place when it opens. */
export default function DashboardTemplate({ children }: { children: ReactNode }) {
  return <div className="settle-in">{children}</div>;
}
