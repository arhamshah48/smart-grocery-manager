"use client";

import { LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { toast } from "sonner";
import { signOutAction } from "@/app/(auth)/actions";
import { Avatar } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { attempt } from "@/lib/attempt";
import { cn } from "@/lib/utilities/cn";

interface UserMenuProps {
  name: string;
  email: string;
  /** Phones only have room for the avatar. */
  isCompact?: boolean;
}

export function UserMenu({ name, email, isCompact }: UserMenuProps) {
  const [, startTransition] = useTransition();

  const signOut = () =>
    startTransition(async () => {
      const result = await attempt(() => signOutAction("local"));
      if (result && !result.ok) toast.error(result.message);
    });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex min-h-11 items-center gap-2.5 rounded-control text-sm transition-colors hover:bg-foreground/5",
          isCompact ? "min-w-11 justify-center" : "w-full px-2 text-left",
        )}
      >
        <Avatar name={name} className="size-7" />
        <span className="sr-only">Account: </span>
        <span className={isCompact ? "sr-only" : "truncate"}>{name}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={isCompact ? "end" : "start"}>
        <DropdownMenuLabel className="max-w-64">
          <span className="block truncate font-medium text-foreground">{name}</span>
          <span className="block truncate">{email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings aria-hidden />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={signOut}>
          <LogOut aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
