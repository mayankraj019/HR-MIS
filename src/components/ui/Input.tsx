import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  requiredIndicator?: boolean;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, label, error, helperText, requiredIndicator, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;
    const isRequired = props.required || requiredIndicator;

    const inputElement = (
      <input
        type={type}
        id={inputId}
        className={cn(
          "flex h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-1 text-sm text-[#122F53] shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#122F53] focus-visible:border-transparent disabled:cursor-not-allowed disabled:opacity-50",
          error && "border-[#B91C1C] focus-visible:ring-[#B91C1C]",
          className
        )}
        ref={ref}
        {...props}
      />
    );

    if (label || error || helperText) {
      return (
        <div className="w-full space-y-1.5">
          {label && (
            <label
              htmlFor={inputId}
              className="text-sm font-medium text-[#122F53] flex items-center gap-1"
            >
              {label}
              {isRequired && <span className="text-[#B91C1C]">*</span>}
            </label>
          )}
          {inputElement}
          {error && <p className="text-xs text-[#B91C1C] font-medium">{error}</p>}
          {!error && helperText && (
            <p className="text-xs text-[#64748B]">{helperText}</p>
          )}
        </div>
      );
    }

    return inputElement;
  }
);
Input.displayName = "Input";

export { Input };
