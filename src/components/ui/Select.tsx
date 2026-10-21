import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  label: string;
  value: string;
  disabled?: boolean;
}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options?: SelectOption[];
  error?: string;
  helperText?: string;
  placeholder?: string;
  requiredIndicator?: boolean;
}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      className,
      children,
      label,
      options,
      error,
      helperText,
      placeholder,
      requiredIndicator,
      id,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const selectId = id || generatedId;
    const isRequired = props.required || requiredIndicator;

    const selectElement = (
      <div className="relative">
        <select
          id={selectId}
          className={cn(
            "flex h-9 w-full appearance-none rounded-md border border-[#E2E8F0] bg-white px-3 py-1 pr-8 text-sm text-[#122F53] shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#122F53] focus-visible:border-transparent disabled:cursor-not-allowed disabled:opacity-50",
            error && "border-[#B91C1C] focus-visible:ring-[#B91C1C]",
            className
          )}
          ref={ref}
          {...props}
        >
          {placeholder && (
            <option value="" disabled className="text-[#64748B]">
              {placeholder}
            </option>
          )}
          {options
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                  {opt.label}
                </option>
              ))
            : children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-[#64748B] opacity-75" />
      </div>
    );

    if (label || error || helperText) {
      return (
        <div className="w-full space-y-1.5">
          {label && (
            <label
              htmlFor={selectId}
              className="text-sm font-medium text-[#122F53] flex items-center gap-1"
            >
              {label}
              {isRequired && <span className="text-[#B91C1C]">*</span>}
            </label>
          )}
          {selectElement}
          {error && <p className="text-xs text-[#B91C1C] font-medium">{error}</p>}
          {!error && helperText && (
            <p className="text-xs text-[#64748B]">{helperText}</p>
          )}
        </div>
      );
    }

    return selectElement;
  }
);
Select.displayName = "Select";

export { Select };
