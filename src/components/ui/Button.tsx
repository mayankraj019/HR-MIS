import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#122F53] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[#122F53] text-white shadow-sm hover:bg-[#0D223D] active:bg-[#0A1A2E]",
        primary:
          "bg-[#122F53] text-white shadow-sm hover:bg-[#0D223D] active:bg-[#0A1A2E]",
        secondary:
          "bg-[#EAF1F8] text-[#122F53] hover:bg-[#D5E5F3] active:bg-[#C2D8EC]",
        destructive:
          "bg-[#B91C1C] text-white shadow-sm hover:bg-[#991B1B] active:bg-[#7F1D1D]",
        danger:
          "bg-[#B91C1C] text-white shadow-sm hover:bg-[#991B1B] active:bg-[#7F1D1D]",
        outline:
          "border border-[#E2E8F0] bg-white text-[#122F53] hover:bg-[#EAF1F8] hover:text-[#122F53]",
        ghost:
          "text-[#122F53] hover:bg-[#EAF1F8] hover:text-[#122F53]",
        link:
          "text-[#1D4ED8] underline-offset-4 hover:underline",
        success:
          "bg-[#15803D] text-white shadow-sm hover:bg-[#166534] active:bg-[#14532D]",
        warning:
          "bg-[#B45309] text-white shadow-sm hover:bg-[#92400E] active:bg-[#78350F]",
        sky:
          "border border-[#87CEEB] bg-[#EAF1F8] text-[#122F53] hover:bg-[#D5E5F3]",
      },
      size: {
        default: "h-9 px-4 py-2 text-sm",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8 text-base",
        icon: "h-9 w-9 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  isLoading?: boolean;
  icon?: React.ReactNode;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, isLoading = false, icon, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-current" />
        ) : (
          icon && <span className="shrink-0">{icon}</span>
        )}
        {children}
      </Comp>
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
