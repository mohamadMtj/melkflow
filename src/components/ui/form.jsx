"use client";

import { useId } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { faNumber, parseInteger, toPersianDigits } from "@/lib/format";

const CONTROL_CLASSES =
  "w-full rounded-control border border-line-strong bg-white text-sm text-ink shadow-soft transition-[border-color,box-shadow] duration-150 placeholder:text-muted/70 focus:border-navy-700 focus:outline-none focus:ring-4 focus:ring-navy-800/10 disabled:cursor-not-allowed disabled:bg-ivory-50 disabled:text-muted aria-[invalid=true]:border-danger aria-[invalid=true]:focus:border-danger aria-[invalid=true]:focus:ring-danger/10";

export function Field({
  id,
  label,
  hint,
  error,
  required = false,
  optional = false,
  className,
  children,
}) {
  const hintId = hint ? `${id}-hint` : null;
  const errorId = error ? `${id}-error` : null;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("space-y-1.5", className)}>
      {label ? (
        <label
          htmlFor={id}
          className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft"
        >
          <span>{label}</span>
          {required ? (
            <>
              <span className="text-danger" aria-hidden="true">
                *
              </span>
              <span className="sr-only">(الزامی)</span>
            </>
          ) : optional ? (
            <span className="text-[10px] font-normal text-muted">(اختیاری)</span>
          ) : null}
        </label>
      ) : null}
      {typeof children === "function"
        ? children({ describedBy, invalid: Boolean(error) })
        : children}
      {error ? (
        <p id={errorId} role="alert" className="text-[11px] leading-5 text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-[11px] leading-5 text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Input({
  label,
  hint,
  error,
  required = false,
  optional = false,
  id,
  className,
  wrapperClassName,
  icon: Icon,
  ...props
}) {
  const autoId = useId();
  const fieldId = id || autoId;

  return (
    <Field
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      optional={optional}
      className={wrapperClassName}
    >
      {({ describedBy, invalid }) => (
        <div className="relative">
          {Icon ? (
            <Icon
              className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
          ) : null}
          <input
            id={fieldId}
            required={required || undefined}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className={cn(CONTROL_CLASSES, "h-11 px-3.5", Icon && "ps-10", className)}
            {...props}
          />
        </div>
      )}
    </Field>
  );
}

export function Textarea({
  label,
  hint,
  error,
  required = false,
  optional = false,
  id,
  className,
  wrapperClassName,
  rows = 4,
  ...props
}) {
  const autoId = useId();
  const fieldId = id || autoId;

  return (
    <Field
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      optional={optional}
      className={wrapperClassName}
    >
      {({ describedBy, invalid }) => (
        <textarea
          id={fieldId}
          rows={rows}
          required={required || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(CONTROL_CLASSES, "resize-y px-3.5 py-3 leading-7", className)}
          {...props}
        />
      )}
    </Field>
  );
}

export function Select({
  label,
  hint,
  error,
  required = false,
  optional = false,
  id,
  className,
  wrapperClassName,
  options = [],
  placeholder,
  children,
  ...props
}) {
  const autoId = useId();
  const fieldId = id || autoId;

  return (
    <Field
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      optional={optional}
      className={wrapperClassName}
    >
      {({ describedBy, invalid }) => (
        <div className="relative">
          <select
            id={fieldId}
            required={required || undefined}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className={cn(
              CONTROL_CLASSES,
              "h-11 cursor-pointer appearance-none bg-none py-0 leading-normal truncate px-3.5 pe-10",
              !props.value && !props.defaultValue && placeholder ? "text-muted" : "",
              className,
            )}
            {...props}
          >
            {placeholder ? (
              <option value="" disabled>
                {placeholder}
              </option>
            ) : null}
            {options.map((option) => (
              <option key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </option>
            ))}
            {children}
          </select>
          <ChevronDown
            className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
        </div>
      )}
    </Field>
  );
}

export function NumberInput({
  value,
  onChange,
  grouped = true,
  ...props
}) {
  const displayValue =
    value === "" || value === null || value === undefined
      ? ""
      : grouped
        ? faNumber(value)
        : toPersianDigits(String(value));

  return (
    <Input
      {...props}
      value={displayValue}
      inputMode="numeric"
      autoComplete="off"
      onChange={(event) => {
        const parsed = parseInteger(event.target.value);
        onChange?.(parsed === null ? "" : parsed);
      }}
    />
  );
}

export function Checkbox({
  label,
  description,
  checked = false,
  onChange,
  disabled = false,
  className,
}) {
  return (
    <label
      className={cn(
        "group inline-flex cursor-pointer items-start gap-2.5",
        disabled && "cursor-not-allowed opacity-60",
        className,
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border border-line-strong bg-white text-transparent transition-colors group-hover:border-navy-400 peer-checked:border-navy-800 peer-checked:bg-navy-800 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-navy-800 peer-focus-visible:ring-offset-2 peer-disabled:cursor-not-allowed"
      >
        <Check className="size-3.5" strokeWidth={2.8} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm leading-5 text-ink-soft">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-[11px] leading-5 text-muted">{description}</span>
        ) : null}
      </span>
    </label>
  );
}

export function Toggle({
  checked = false,
  onChange,
  label,
  description,
  disabled = false,
  id,
}) {
  const autoId = useId();
  const fieldId = id || autoId;
  const descriptionId = description ? `${fieldId}-description` : undefined;

  return (
    <div className="flex items-start justify-between gap-6">
      <div className="min-w-0">
        <p id={`${fieldId}-label`} className="text-sm font-semibold text-ink">
          {label}
        </p>
        {description ? (
          <p id={descriptionId} className="mt-1 text-xs leading-6 text-muted">
            {description}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        id={fieldId}
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${fieldId}-label`}
        aria-describedby={descriptionId}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center justify-start rounded-full border p-0.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
          checked ? "border-navy-800 bg-navy-800" : "border-line-strong bg-ivory-300",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "inline-block size-[18px] rounded-full bg-white shadow-soft transition-transform duration-200",
            checked ? "-translate-x-[22px]" : "translate-x-0",
          )}
        />
      </button>
    </div>
  );
}
