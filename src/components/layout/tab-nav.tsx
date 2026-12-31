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
      <ul
        ref={list}
        className="glide -mx-1 mb-5 flex w-fit max-w-[calc(100%+0.5rem)] scrollbar-none gap-0.5 overflow-x-auto rounded-container glass p-1 [--glide-radius:0.875rem]"
      >
        {tabs.map(({ href, label: name }) => {
          const isActive = pathname === href;
          return (
            <li key={href} className="shrink-0">
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center rounded-[0.875rem] px-3.5 text-sm whitespace-nowrap transition-colors focus-visible:-outline-offset-2",
                  isActive
                    ? "font-medium text-accent-foreground"
                    : "text-muted-foreground hover:text-foreground",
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
