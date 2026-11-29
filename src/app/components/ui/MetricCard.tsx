import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Card } from "./Card";
import { cn } from "./utils";

export interface MetricTrend {
  value: string;
  isPositive?: boolean;
  label?: string;
}

export interface MetricCardProps {
  title: string;
  value: ReactNode;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  iconColor?: "emerald" | "amber" | "terracotta" | "indigo" | "purple" | "primary";
  trend?: MetricTrend;
  badge?: ReactNode;
  action?: ReactNode;
  onClick?: () => void;
  className?: string;
  glow?: boolean | "emerald" | "amber" | "terracotta" | "indigo" | "purple" | "primary";
}

const haloClasses: Record<string, string> = {
  emerald: "metric-halo-emerald",
  amber: "metric-halo-amber",
  terracotta: "metric-halo-terracotta",
  indigo: "metric-halo-indigo",
  purple: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 shadow-xs",
  primary: "metric-halo-primary",
};

export function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  iconColor = "primary",
  trend,
  badge,
  action,
  onClick,
  className = "",
  glow = false,
}: MetricCardProps) {

  const Summary = onClick ? "button" : "div";

  return (
    <Card
      variant="metric"
      className={cn(
        "p-5 sm:p-6 relative group h-full",
        Boolean(glow) && "border-primary/30",
        className
      )}
    >
      <Summary {...(onClick ? { type: "button" as const, onClick, "aria-label": title } : {})} className="relative flex w-full items-start justify-between gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug text-ink-secondary">
            {title}
          </p>

          <div className="mt-2 flex items-baseline gap-2 flex-wrap">
            <span className="text-3xl font-semibold tabular-nums tracking-tight text-ink font-sans leading-tight break-words">
              {value}
            </span>
            {badge}
          </div>

          {trend && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium">
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold text-[11px]",
                  trend.isPositive === undefined
                    ? "bg-secondary text-ink-secondary"
                    : trend.isPositive
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "bg-red-500/10 text-red-600 dark:text-red-400"
                )}
              >
                {trend.isPositive === undefined ? null : trend.isPositive ? (
                  <ArrowUpRight className="h-3 w-3 shrink-0" />
                ) : (
                  <ArrowDownRight className="h-3 w-3 shrink-0" />
                )}
                {trend.value}
              </span>
              {trend.label && (
                <span className="text-ink-secondary text-xs leading-relaxed">{trend.label}</span>
              )}
            </div>
          )}

          {subtitle && (
            <p className="mt-2 text-xs text-ink-secondary leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {Icon && (
          <div
            className={cn(
              "metric-halo shrink-0",
              haloClasses[iconColor]
            )}
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
          </div>
        )}
      </Summary>

      {action && (
        <div className="mt-4 pt-3 border-t border-surface-border/60">{action}</div>
      )}
    </Card>
  );
}
