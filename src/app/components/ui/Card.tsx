import type { HTMLAttributes, KeyboardEvent, MouseEvent, ReactNode } from "react";

type HtmlDivProps = Omit<HTMLAttributes<HTMLDivElement>, "children">;
export type CardVariant = "default" | "glass" | "gradient" | "interactive" | "glow" | "metric" | "outline";
interface CardProps extends HtmlDivProps {
  children: ReactNode;
  variant?: CardVariant;
  hover?: boolean;
}

// Keep legacy variant names compatible while sharing a small set of surfaces.
const surfaces: Record<CardVariant, string> = {
  default: "bg-card border-surface-border",
  glass: "bg-card border-surface-border",
  gradient: "bg-card border-surface-border",
  interactive: "bg-card border-surface-border",
  glow: "bg-card border-primary/30",
  metric: "bg-card border-surface-border",
  outline: "bg-transparent border-surface-border shadow-none",
};

export function Card({ children, variant = "default", hover = false, className = "", onClick, onKeyDown, role, tabIndex, ...props }: CardProps) {
  const actionable = Boolean(onClick);
  const keyboardClick = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (!event.defaultPrevented && event.target === event.currentTarget && actionable && (!role || role === "button") && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      event.currentTarget.click();
    }
  };
  const activate = (event: MouseEvent<HTMLDivElement>) => {
    const control = event.target instanceof Element ? event.target.closest('a, button, input, select, textarea, [role="button"]') : null;
    if (control && control !== event.currentTarget && event.currentTarget.contains(control)) return;
    onClick?.(event);
  };
  return <div
    {...props}
    data-card="true"
    data-card-variant={variant}
    className={`bm-card relative min-w-0 rounded-2xl border ${surfaces[variant]} ${actionable ? "bm-card-actionable cursor-pointer" : ""} ${actionable && hover ? "bm-card-lift" : ""} ${className}`}
    role={role ?? (actionable ? "button" : undefined)}
    tabIndex={tabIndex ?? (actionable ? 0 : undefined)}
    onClick={onClick ? activate : undefined}
    onKeyDown={keyboardClick}
  >{children}</div>;
}
