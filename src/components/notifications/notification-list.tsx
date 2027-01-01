"use client";

import { CalendarClock, CalendarDays, type LucideIcon, PackageOpen, Tag, Wallet } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { startTransition } from "react";
import { markReadAction } from "@/app/(dashboard)/notifications/actions";
import { RowList } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { useRunAction } from "@/hooks/use-run-action";
import type { Notification, NotificationKind } from "@/lib/notifications/build";

const ICONS: Record<NotificationKind, LucideIcon> = {
  date: CalendarClock,
  low: PackageOpen,
  budget: Wallet,
  meal: CalendarDays,
  price: Tag,
};

interface NotificationListProps {
  householdId: string;
  notifications: Notification[];
}

export function NotificationList({ householdId, notifications }: NotificationListProps) {
  // The link opens either way. Should this fail, it only stays marked as new.
  const markOne = (key: string) =>
    startTransition(() => void markReadAction(householdId, [key]).catch(() => undefined));
  return (
    <RowList>
      {notifications.map(({ key, kind, title, detail, href }) => {
        const Icon = ICONS[kind];
        return (
          <li key={key} className="relative flex items-center gap-4 px-4 py-3 hover:bg-muted/50">
            <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <Link
                href={href as Route}
                onClick={() => markOne(key)}
                className="font-medium break-words after:absolute after:inset-0"
              >
                {title}
              </Link>
              <p className="text-sm break-words text-muted-foreground">{detail}</p>
            </div>
          </li>
        );
      })}
    </RowList>
  );
}

export function MarkAllRead({ householdId, keys }: { householdId: string; keys: string[] }) {
  const { run, isPending, error } = useRunAction();
  return (
    <div className="grid gap-2">
      <Button
        variant="secondary"
        isPending={isPending}
        onClick={() => run(() => markReadAction(householdId, keys))}
      >
        Mark all as read
      </Button>
      <FormError>{error}</FormError>
    </div>
  );
}
