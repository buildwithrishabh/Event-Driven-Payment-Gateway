import { forwardRef, useId } from "react";
import { ChevronDown } from "lucide-react";
import { Field } from "./Input.jsx";

const Select = forwardRef(function Select(
  {
    label,
    hint,
    error,
    required,
    id,
    icon: Icon,
    compact = false,
    className = "",
    children,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const selectId = id || generatedId;

  const control = (
    <div className="relative flex items-center">
      {Icon && (
        <Icon
          className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-fin-muted"
          aria-hidden="true"
        />
      )}
      <select
        ref={ref}
        id={selectId}
        className={`input appearance-none cursor-pointer ${
          compact
            ? "min-h-[38px] sm:min-h-0 sm:h-9 py-1.5 text-xs font-medium pr-8"
            : "pr-10"
        } ${Icon ? (compact ? "pl-8" : "pl-9") : ""} ${className}`}
        aria-invalid={Boolean(error)}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-fin-muted ${
          compact ? "right-2.5 h-3.5 w-3.5" : "right-3 h-4 w-4"
        }`}
        aria-hidden="true"
      />
    </div>
  );

  if (!label && !hint && !error) {
    return control;
  }

  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      required={required}
      htmlFor={selectId}
    >
      {control}
    </Field>
  );
});

export default Select;
