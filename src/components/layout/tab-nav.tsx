"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utilities/cn";

/** A few pages that belong together, under one page header. Scrolls sideways when they don't fit. */
export function TabNav({ label, tabs }: { label: string; tabs: { href: Route; label: string }[] }) {
  const pathname = usePathname();
  const list = useRef<HTMLUListElement>(null);

  // The open tab may be out of sight. Only the tabs move, not the page.
  useEffect(() => {
    const tab = list.current?.querySelector<HTMLElement>("[aria-current]");
    if (tab && list.current) list.current.scrollLeft = tab.offsetLeft - 48;
  }, [pathname]);

  return (
    <nav aria-label={label} className="-mt-3 lg:-mt-5">
      <ul ref={list} className="relative -mx-3 -mb-px flex scrollbar-none gap-1 overflow-x-auto">
        {tabs.map(({ href, label: name }) => {
          const isActive = pathname === href;
          return (
            <li key={href} className="shrink-0">
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center border-b-2 px-3 text-sm whitespace-nowrap transition-colors focus-visible:-outline-offset-2",
                  isActive
                    ? "border-primary font-medium"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {name}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
