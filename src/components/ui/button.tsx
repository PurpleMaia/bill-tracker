import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/core/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border border-transparent text-sm font-semibold ring-offset-background transition-[color,background-color,border-color,box-shadow,transform] duration-100 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-ulu-600",
        // The one civic action in view (Testify, Contact, Submit): solid
        // `alaea` fill (deep teal), bold white text, no glow or gradient.
        act: "border-alaea bg-alaea font-bold text-paper-raised hover:border-alaea-700 hover:bg-alaea-700 active:translate-y-px",
        // The same kind of action when it isn't urgent: white with a Salmon outline.
        "act-outline": "border-alaea bg-paper-raised text-alaea hover:bg-alaea-100 hover:text-alaea-700",
        destructive:
          "border-lehua bg-paper-raised text-lehua hover:bg-lehua-100",
        outline:
          "border-rule-strong bg-paper-raised hover:bg-accent hover:text-accent-foreground",
        secondary:
          "border-rule-strong bg-paper-raised text-foreground hover:bg-accent",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline decoration-1 underline-offset-[3px] hover:decoration-2",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3",
        // Compact inline actions (cards, toolbars). 32px keeps a comfortable
        // tap target; use this instead of ad-hoc h-6/h-7 overrides.
        xs: "h-8 gap-1.5 rounded-md px-2.5 text-xs",
        lg: "h-11 rounded-md px-8",
        icon: "h-10 w-10",
        "icon-sm": "h-8 w-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
