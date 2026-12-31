"use client";

import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { BOTTOM_BAR_MODULES, isActivePath, OVERFLOW_MODULES } from "@/constants/navigation";
import { cn } from "@/lib/utilities/cn";
import { NavList } from "./nav-list";

const itemClasses =
  "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[1.375rem] text-xs transition duration-200 active:scale-95 [&_svg]:size-5";

export function BottomBar() {
  const pathname = usePathname();
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const isInOverflow = OVERFLOW_MODULES.some(({ href }) => isActivePath(pathname, href));

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-panel glass lg:hidden"
    >
      <ul className="glide grid grid-cols-5 p-1 [--glide-radius:1.375rem]">
        {BOTTOM_BAR_MODULES.map(({ href, shortLabel, icon: Icon }) => {
          const isActive = isActivePath(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  itemClasses,
                  isActive ? "font-semibold text-accent-foreground" : "text-muted-foreground",
                )}
              >
                <Icon aria-hidden />
                {shortLabel}
              </Link>
            </li>
          );
        })}
        <li>
          <Dialog open={isMoreOpen} onOpenChange={setIsMoreOpen}>
            <DialogTrigger
              aria-current={isInOverflow ? "true" : undefined}
              className={cn(
                itemClasses,
                "w-full",
                isInOverflow ? "font-semibold text-accent-foreground" : "text-muted-foreground",
              )}
            >
              <Ellipsis aria-hidden />
              More
            </DialogTrigger>
            <DialogContent title="More">
              <div className="-mx-2.5">
                <NavList show="overflow" onNavigate={() => setIsMoreOpen(false)} />
              </div>
            </DialogContent>
          </Dialog>
        </li>
      </ul>
    </nav>
  );
}
