import { forwardRef, useId } from "react";

export function Field({ label, hint, error, required, children, htmlFor, describedById }) {
  return (
    <div>
      {label && (
        <label className="label" htmlFor={htmlFor}>
          {label}
          {required && <span className="ml-0.5 text-rose-600 dark:text-rose-400">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={describedById} className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : (
        hint && (
          <p id={describedById} className="hint">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

const Input = forwardRef(function Input(
  { label, hint, error, required, id, className = "", prefix, suffix, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const descId = `${inputId}-desc`;

  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      required={required}
      htmlFor={inputId}
      describedById={error || hint ? descId : undefined}
    >
      <div className="relative flex items-center">
        {prefix && (
          <span className="pointer-events-none absolute left-3.5 text-sm text-fin-muted">
            {prefix}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          className={`input ${prefix ? "pl-9" : ""} ${suffix ? "pr-11" : ""} ${
            error ? "input-error" : ""
          } ${className}`}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? descId : undefined}
          {...props}
        />
        {suffix && (
          <span className="absolute right-3 text-xs font-medium text-fin-muted">
            {suffix}
          </span>
        )}
      </div>
    </Field>
  );
});

export default Input;
