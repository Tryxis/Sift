import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

// One pair: the gold primary for the main action, the outline for everything else.
// Buttons step 1px on hover and press on click; 44px tall on a phone, 40px (sm 36px) from 640px.
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-well text-sm font-medium transition-[transform,background-color,border-color,color] duration-200 ease-out active:translate-y-px active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 [@media(hover:hover)]:hover:-translate-y-px",
  {
    variants: {
      variant: {
        default: "bg-accent text-accent-foreground hover:bg-accent-hover",
        outline: "border border-border-strong bg-transparent text-foreground hover:border-dim hover:bg-foreground/[0.04]",
        ghost: "text-muted-foreground hover:bg-muted hover:text-foreground",
        dashed: "border border-dashed border-border-strong text-muted-foreground hover:border-dim hover:text-foreground",
      },
      size: {
        default: "h-11 px-5 text-[15px] fine:h-10",
        sm: "h-11 px-3.5 fine:h-9",
        icon: "h-11 w-11 fine:h-9 fine:w-9",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

const Button = React.forwardRef(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : "button";
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
});
Button.displayName = "Button";

export { Button, buttonVariants };
