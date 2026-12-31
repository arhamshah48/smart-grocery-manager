"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActivePath, OVERFLOW_MODULES, SIDEBAR_MODULES } from "@/constants/navigation";
import { cn } from "@/lib/utilities/cn";

interface NavListProps {
  /** "overflow" is what the bottom bar on phones has no room for. */
  show: "all" | "overflow";
  onNavigate?: () => void;
}

export function NavList({ show, onNavigate }: NavListProps) {
  const pathname = usePathname();
  const modules = show === "all" ? SIDEBAR_MODULES : OVERFLOW_MODULES;

  return (
    <ul className="grid gap-0.5">
      {modules.map(({ href, label, icon: Icon, planned }) => {
        const isActive = isActivePath(pathname, href);
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-control px-2.5 text-sm transition-colors lg:min-h-8.5",
                isActive
                  ? "bg-accent font-medium text-accent-foreground"
                  : "text-foreground hover:bg-foreground/5",
              )}
            >
              <Icon className={cn("size-4.5 shrink-0", !isActive && "text-muted-foreground")} aria-hidden />
              {label}
              {planned && <span className="ml-auto text-xs text-muted-foreground">Soon</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
