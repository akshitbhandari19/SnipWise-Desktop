/**
 * Button primitives.
 *
 * Thin wrappers around the `.btn-*` component classes from globals.css so
 * every call site gets consistent sizing + focus handling. Icons are passed
 * as children so the layout stays flexible.
 */
import React from "react";

type Variant = "primary" | "secondary" | "secondaryDark" | "icon" | "ghost";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

const VARIANT_CLASS: Record<Variant, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  secondaryDark: "btn-secondary-dark",
  icon: "btn-icon",
  // Ghost = transparent until hover; used for subtle inline actions.
  ghost:
    "inline-flex items-center justify-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:bg-surface-card hover:text-ink",
};

export function Button({
  variant = "primary",
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button className={`${VARIANT_CLASS[variant]} ${className}`} {...rest}>
      {children}
    </button>
  );
}

/** An icon-only button sized to match the icon variant. */
export function IconButton({
  label,
  className = "",
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={`btn-icon ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}