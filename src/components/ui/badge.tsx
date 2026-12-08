import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/core/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80",
        outline: "border-rule-strong text-foreground",
        // Stamps: record-style status marks. Always worded; colour only reinforces.
        hearing: "border-alaea-800 bg-alaea-100 font-mono text-[11px] uppercase tracking-[0.06em] text-alaea-800",
        info: "border-ulu bg-ulu-100 font-mono text-[11px] uppercase tracking-[0.06em] text-ulu",
        passed: "border-kalo bg-kalo-100 font-mono text-[11px] uppercase tracking-[0.06em] text-kalo",
        failed: "border-lehua bg-lehua-100 font-mono text-[11px] uppercase tracking-[0.06em] text-lehua",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
