import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#122F53] focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[#122F53] text-white shadow hover:bg-[#0D223D]",
        secondary:
          "border-transparent bg-[#EAF1F8] text-[#122F53] hover:bg-[#D5E5F3]",
        destructive:
          "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
        success:
          "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
        warning:
          "border-[#FDE68A] bg-[#FEF3C7] text-[#B45309]",
        info:
          "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
        outline:
          "border-[#E2E8F0] text-[#64748B]",
        sky:
          "border-[#87CEEB] bg-[#EAF1F8] text-[#122F53]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
