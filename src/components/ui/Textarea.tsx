import * as React from "react";
import { cn } from "@/lib/utils";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
  requiredIndicator?: boolean;
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, helperText, requiredIndicator, id, ...props }, ref) => {
    const generatedId = React.useId();
    const textareaId = id || generatedId;
    const isRequired = props.required || requiredIndicator;

    const textareaElement = (
      <textarea
        id={textareaId}
        className={cn(
          "flex min-h-[80px] w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#122F53] shadow-sm placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#122F53] focus-visible:border-transparent disabled:cursor-not-allowed disabled:opacity-50",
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
              htmlFor={textareaId}
              className="text-sm font-medium text-[#122F53] flex items-center gap-1"
            >
              {label}
              {isRequired && <span className="text-[#B91C1C]">*</span>}
            </label>
          )}
          {textareaElement}
          {error && <p className="text-xs text-[#B91C1C] font-medium">{error}</p>}
          {!error && helperText && (
            <p className="text-xs text-[#64748B]">{helperText}</p>
          )}
        </div>
      );
    }

    return textareaElement;
  }
);
Textarea.displayName = "Textarea";

export { Textarea };
