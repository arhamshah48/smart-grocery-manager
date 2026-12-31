import type { ReactNode } from "react";
import { cn } from "@/lib/utilities/cn";

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-7 lg:pb-9">
      <div className="grid min-w-0 gap-1 wrap-anywhere">
        <h1 className="text-2xl">{title}</h1>
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>
      {action}
    </header>
  );
}

interface ShelfProps {
  title: string;
  /** How many things are on it. */
  count?: string | number;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * The layout every page is built from: a line, a label on the left, and what sits on that shelf
 * on the right. On phones the label moves above.
 */
export function Shelf({ title, count, description, action, children, className }: ShelfProps) {
  return (
    <section
      className={cn(
        "grid gap-x-10 gap-y-4 border-t border-border py-7 lg:grid-cols-[13rem_minmax(0,1fr)] lg:py-8",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4 lg:flex-col lg:justify-start lg:gap-3">
        <div className="grid gap-1">
          <h2 className="text-base">
            {title}
            {count !== undefined && (
              <span className="ml-2 font-normal text-muted-foreground figures">{count}</span>
            )}
          </h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** A bordered list. Rows are divided by lines rather than sitting in cards of their own. */
export function RowList({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <ul
      className={cn(
        "divide-y divide-border rounded-container border border-border bg-card shadow-[inset_0_1px_0_var(--glass-edge)]",
        className,
      )}
    >
      {children}
    </ul>
  );
}
