import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utilities/cn";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-control text-sm font-medium whitespace-nowrap transition duration-200 select-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-55 aria-disabled:pointer-events-none aria-disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_6px_16px_-8px_var(--primary)] hover:bg-primary-hover",
        secondary:
          "border border-foreground/20 bg-card text-foreground shadow-[inset_0_1px_0_var(--glass-edge)] hover:bg-muted",
        ghost: "text-foreground hover:bg-foreground/7",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive-hover",
        link: "text-primary underline decoration-primary/35 underline-offset-4 hover:decoration-primary",
      },
      // 44px tall on touch screens, tighter with a mouse.
      size: {
        default: "h-11 px-4 lg:h-9",
        icon: "size-11 lg:size-9",
        inline: "h-auto p-0",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean; isPending?: boolean };

export function Button({
  className,
  variant,
  size,
  asChild,
  isPending,
  children,
  type,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    // While pending it stays focusable, so keyboard and screen reader users don't lose their place.
    <button
      type={type ?? "button"}
      className={classes}
      aria-disabled={isPending || undefined}
      {...props}
      onClick={isPending ? (event) => event.preventDefault() : props.onClick}
    >
      {isPending && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
