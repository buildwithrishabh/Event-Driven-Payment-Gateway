import {
  Children,
  Fragment,
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { Field } from "./Input.jsx";

function extractOptions(children) {
  const list = [];
  Children.forEach(children, (child) => {
    if (!child) return;
    if (child.type === Fragment) {
      list.push(...extractOptions(child.props?.children));
      return;
    }
    if (child.type === "option") {
      const label = child.props?.children;
      const value =
        child.props?.value !== undefined ? String(child.props.value) : String(label ?? "");
      list.push({
        value,
        label,
        disabled: Boolean(child.props?.disabled),
      });
    }
  });
  return list;
}

const Select = forwardRef(function Select(
  {
    label,
    hint,
    error,
    required,
    id,
    name,
    value,
    defaultValue,
    onChange,
    disabled = false,
    icon: Icon,
    compact = false,
    className = "",
    children,
    "aria-label": ariaLabel,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const selectId = id || generatedId;
  const listboxId = `${selectId}-listbox`;

  const options = useMemo(() => extractOptions(children), [children]);
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState(() =>
    defaultValue !== undefined ? String(defaultValue) : options[0]?.value ?? "",
  );
  const currentValue = isControlled ? String(value ?? "") : internalValue;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuStyle, setMenuStyle] = useState(null);

  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const setTriggerRefs = useCallback(
    (node) => {
      triggerRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  const selectedOption =
    options.find((opt) => opt.value === currentValue) || options[0] || null;

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const minWidth = Math.max(rect.width, 160);
    const maxAllowedWidth = Math.min(Math.max(minWidth, rect.width), viewportWidth - 16);
    const left = Math.min(Math.max(8, rect.left), viewportWidth - maxAllowedWidth - 8);

    const estimatedHeight = Math.min(options.length * 36 + 14, 260);
    const spaceBelow = viewportHeight - rect.bottom - 8;
    const openUpward = spaceBelow < estimatedHeight && rect.top > spaceBelow;

    setMenuStyle({
      position: "fixed",
      left: `${left}px`,
      minWidth: `${rect.width}px`,
      maxWidth: `${maxAllowedWidth}px`,
      ...(openUpward
        ? { bottom: `${viewportHeight - rect.top + 6}px` }
        : { top: `${rect.bottom + 6}px` }),
    });
  }, [options.length]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const selectedIdx = options.findIndex((o) => o.value === currentValue && !o.disabled);
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);

    function handleOutside(e) {
      if (
        triggerRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKey(e) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handleReposition() {
      updatePosition();
    }

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside, { passive: true });
    window.addEventListener("keydown", handleKey);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open, updatePosition, options, currentValue]);

  const selectValue = useCallback(
    (nextVal) => {
      if (!isControlled) {
        setInternalValue(nextVal);
      }
      onChange?.({
        target: { value: nextVal, name },
        currentTarget: { value: nextVal, name },
      });
      setOpen(false);
      triggerRef.current?.focus();
    },
    [isControlled, name, onChange],
  );

  function handleTriggerKeyDown(e) {
    if (disabled) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const step = e.key === "ArrowDown" ? 1 : -1;
      let next = activeIndex;
      for (let i = 0; i < options.length; i += 1) {
        next = (next + step + options.length) % options.length;
        if (!options[next]?.disabled) {
          setActiveIndex(next);
          break;
        }
      }
    } else if (e.key === "Enter" || e.key === " ") {
      if (open && activeIndex >= 0 && options[activeIndex] && !options[activeIndex].disabled) {
        e.preventDefault();
        selectValue(options[activeIndex].value);
      }
    }
  }

  const control = (
    <div className="relative flex items-center">
      <button
        ref={setTriggerRefs}
        id={selectId}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        aria-invalid={Boolean(error)}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className={`input flex items-center justify-between gap-2 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
          compact
            ? "min-h-[38px] sm:min-h-0 sm:h-9 py-1.5 text-xs font-medium"
            : ""
        } ${open ? "border-[#4338CA] ring-2 ring-[#4338CA]/15 dark:border-[#6366F1] dark:ring-[#6366F1]/20" : ""} ${className}`}
        {...props}
      >
        <span className="flex min-w-0 items-center gap-2">
          {Icon && (
            <Icon
              className="h-3.5 w-3.5 shrink-0 text-fin-muted"
              aria-hidden="true"
            />
          )}
          <span className="truncate">
            {selectedOption ? selectedOption.label : ""}
          </span>
        </span>
        <ChevronDown
          className={`shrink-0 text-fin-muted transition-transform duration-150 ${
            compact ? "h-3.5 w-3.5" : "h-4 w-4"
          } ${open ? "rotate-180 text-[#4338CA] dark:text-[#818CF8]" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open &&
        menuStyle &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={menuStyle}
            className="z-[70] max-h-64 overflow-y-auto rounded-xl border border-fin-border bg-fin-card p-1.5 shadow-xl ring-1 ring-black/5 dark:bg-fin-inset dark:ring-white/10 animate-scale-in"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === currentValue;
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => !opt.disabled && selectValue(opt.value)}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    opt.disabled
                      ? "cursor-not-allowed opacity-45 text-fin-muted"
                      : isSelected
                        ? "bg-[#EEF2FF] text-[#4338CA] dark:bg-[#1E253B] dark:text-[#818CF8]"
                        : isHighlighted
                          ? "bg-fin-navActive/45 text-fin-primary"
                          : "text-fin-secondary hover:bg-fin-navActive/40 hover:text-fin-primary"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-[#4338CA] dark:text-[#818CF8]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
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
