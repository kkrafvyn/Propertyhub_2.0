import { Link } from "react-router";
import type { LucideIcon } from "lucide-react";
import { Button, buttonVariants } from "../ui/Button";
import { Card } from "../ui/Card";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  secondaryActionHref?: string;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
  secondaryActionLabel,
  secondaryActionHref,
  className = "",
}: EmptyStateProps) {
  return (
    <Card
      className={`relative overflow-hidden p-8 sm:p-12 text-center border-surface-border bg-card shadow-card ${className}`}
      role="status"
      aria-live="polite"
    >
      <div className="relative z-10">
        {Icon && (
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-surface-border bg-secondary text-primary">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </div>
        )}

        <h3 className="mb-2 text-xl font-serif font-medium tracking-tight text-ink">
          {title}
        </h3>

        <p className="mx-auto mb-6 max-w-md text-sm leading-relaxed text-ink-secondary">
          {description}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {actionLabel && actionHref && (
            <Link
              to={actionHref}
              aria-label={actionLabel}
              className={buttonVariants({ size: "sm", className: "shadow-xs" })}
            >
              {actionLabel}
            </Link>
          )}
          {actionLabel && onAction && !actionHref && (
            <Button size="sm" onClick={onAction} aria-label={actionLabel} className="shadow-xs">
              {actionLabel}
            </Button>
          )}
          {secondaryActionLabel && secondaryActionHref && (
            <Link
              to={secondaryActionHref}
              aria-label={secondaryActionLabel}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {secondaryActionLabel}
            </Link>
          )}
        </div>
      </div>
    </Card>
  );
}
