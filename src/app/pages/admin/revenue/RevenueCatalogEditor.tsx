import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Switch } from "../../../components/ui/switch";
import { Link } from "react-router";
import { toast } from "sonner";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { Input } from "../../../components/ui/Input";
import { NativeSelectControl } from "../../../components/ui/NativeSelect";
import {
  revenueManagementService,
  type FeeType,
  type RevenueRule,
} from "../../../../lib/revenue-management.service";

const GROUP_LABELS: Record<string, string> = {
  bundles: "Offer bundles",
  payments: "Payments & platform fees",
  saas: "Software subscriptions",
  listings: "Listings & marketing",
  trust: "Trust & verification",
  marketplace: "Marketplace commissions",
  partners: "Partner referrals",
  services: "Professional services",
  vertical: "Estates & vertical OS",
  enterprise: "Enterprise",
  ai: "AI & automation",
  messaging: "Messaging credits",
  ecosystem: "Ecosystem & data",
  other: "Other",
};

const GROUP_ORDER = [
  "bundles",
  "payments",
  "saas",
  "listings",
  "trust",
  "marketplace",
  "partners",
  "services",
  "vertical",
  "enterprise",
  "ai",
  "messaging",
  "ecosystem",
  "other",
];

const STAGE_ORDER = ["now", "next", "later", "not_now"] as const;

type QuickFilter = "all" | "payments" | "saas" | "bundles";

function stageOf(rule: RevenueRule) {
  return String(rule.metadata?.stage || "later").toLowerCase();
}

function groupOf(rule: RevenueRule) {
  const categories: Record<string, string> = {
    transaction_fees: "payments",
    platform_fees: "payments",
    booking_fees: "payments",
    wallet_fees: "payments",
    escrow_fees: "payments",
    listing_fees: "listings",
    verification_fees: "trust",
    marketplace_commissions: "marketplace",
    enterprise_pricing: "enterprise",
    saas_subscriptions: "saas",
    professional_services: "services",
    vertical_ops: "vertical",
    partner_referrals: "partners",
    messaging_credits: "messaging",
    ai_usage: "ai",
    ecosystem: "ecosystem",
  };
  return String(
    rule.metadata?.group || categories[rule.category] || "other",
  ).toLowerCase();
}

function architectureLabel(rule: RevenueRule) {
  const id = rule.metadata?.architecture_id ?? rule.metadata?.stream_id;
  if (id == null) return null;
  const raw = String(id);
  if (raw.startsWith("bundle-")) return raw.replace("bundle-", "B");
  const num = Number(raw);
  if (Number.isFinite(num)) return String(num).padStart(2, "0");
  return raw;
}

function StageBadge({ stage }: { stage: string }) {
  const variant =
    stage === "now" ? "success" : stage === "next" ? "warning" : "secondary";
  return (
    <Badge
      variant={variant as "success" | "warning" | "secondary"}
      className="uppercase text-[10px]"
    >
      {stage.replace("_", " ")}
    </Badge>
  );
}

type DraftRule = RevenueRule & { dirty?: boolean };

function CatalogRow({
  rule,
  onChange,
  onSave,
  onToggle,
  saving,
}: {
  rule: DraftRule;
  onChange: (next: DraftRule) => void;
  onSave: () => void;
  onToggle: (enabled: boolean) => void;
  saving: boolean;
}) {
  const description = String(rule.metadata?.description || "");
  const priceHint = String(rule.metadata?.price_hint || "");
  const planKey = String(
    rule.metadata?.plan_key || rule.applies_to?.plan_key || "",
  );
  const arch = architectureLabel(rule);

  return (
    <article
      aria-label={`${rule.label} revenue avenue`}
      className="rounded-xl border border-border bg-card/40 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {arch ? (
              <span className="text-xs font-mono text-muted-foreground">
                #{arch}
              </span>
            ) : null}
            <h3 className="font-semibold text-sm sm:text-base">{rule.label}</h3>
            <StageBadge stage={stageOf(rule)} />
            <Badge variant={rule.enabled ? "success" : "secondary"}>
              {rule.enabled ? "ON" : "OFF"}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground font-mono">
            {rule.rule_key}
          </p>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
          {priceHint ? (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Suggested range: {priceHint}
            </p>
          ) : null}
          {planKey ? (
            <Link
              to="/admin/revenue/agency-plans"
              className="text-xs text-primary underline-offset-2 hover:underline"
            >
              Edit matching plan ({planKey})
            </Link>
          ) : null}
        </div>
        <div className="flex items-center gap-3 text-sm font-medium shrink-0">
          <Switch
            id={`avenue-${rule.rule_key}`}
            aria-label={`Use ${rule.label}`}
            checked={rule.enabled}
            onCheckedChange={onToggle}
            disabled={saving}
          />
          <label htmlFor={`avenue-${rule.rule_key}`}>Use this avenue</label>
        </div>
      </div>

      <details>
        <summary className="cursor-pointer text-sm font-medium text-primary">
          Edit price {rule.dirty ? "· Unsaved changes" : "and billing details"}
        </summary>
        <fieldset
          disabled={saving}
          className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7"
        >
          <div>
            <label className="text-xs text-muted-foreground block mb-1">
              Fee type
            </label>
            <NativeSelectControl
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              value={rule.fee_type}
              onChange={(event) =>
                onChange({
                  ...rule,
                  fee_type: event.target.value as FeeType,
                  dirty: true,
                })
              }
            >
              <option value="percentage">Percentage</option>
              <option value="fixed">Fixed amount</option>
              <option value="tiered">Tiered</option>
              <option value="custom">Custom / quote</option>
            </NativeSelectControl>
          </div>
          <div>
            <Input
              label={rule.fee_type === "percentage" ? "Rate %" : "Price"}
              type="number"
              step="0.01"
              value={rule.fee_value ?? ""}
              onChange={(event) =>
                onChange({
                  ...rule,
                  fee_value:
                    event.target.value === ""
                      ? null
                      : Number(event.target.value),
                  dirty: true,
                })
              }
            />
          </div>
          <div>
            <Input
              label="Secondary (optional)"
              type="number"
              step="0.01"
              value={rule.fee_value_secondary ?? ""}
              onChange={(event) =>
                onChange({
                  ...rule,
                  fee_value_secondary:
                    event.target.value === ""
                      ? null
                      : Number(event.target.value),
                  dirty: true,
                })
              }
            />
          </div>
          <div>
            <Input
              label="Min fee"
              type="number"
              step="0.01"
              value={rule.min_fee ?? ""}
              onChange={(event) =>
                onChange({
                  ...rule,
                  min_fee:
                    event.target.value === ""
                      ? null
                      : Number(event.target.value),
                  dirty: true,
                })
              }
            />
          </div>
          <div>
            <Input
              label="Max fee"
              type="number"
              step="0.01"
              value={rule.max_fee ?? ""}
              onChange={(event) =>
                onChange({
                  ...rule,
                  max_fee:
                    event.target.value === ""
                      ? null
                      : Number(event.target.value),
                  dirty: true,
                })
              }
            />
          </div>
          <div>
            <Input
              label="Currency"
              value={rule.currency}
              onChange={(event) =>
                onChange({
                  ...rule,
                  currency: event.target.value.toUpperCase(),
                  dirty: true,
                })
              }
            />
          </div>
          <div className="flex items-end">
            <Button
              variant={rule.dirty ? "gradient" : "outline"}
              size="sm"
              className="w-full"
              disabled={saving || !rule.dirty}
              onClick={() => void onSave()}
            >
              {saving ? "Saving…" : rule.dirty ? "Save price" : "Saved"}
            </Button>
          </div>
        </fieldset>
      </details>
    </article>
  );
}

export function RevenueCatalogEditor() {
  const [rules, setRules] = useState<DraftRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [filterStage, setFilterStage] = useState<string>("all");
  const [filterGroup, setFilterGroup] = useState<string>("all");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loadError, setLoadError] = useState(false);
  const operation = useRef(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(false);
      const data = await revenueManagementService.listRules();
      setRules(data.map((rule) => ({ ...rule, dirty: false })));
    } catch (error) {
      console.error(error);
      setLoadError(true);
      toast.error("Unable to load revenue avenues.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    return rules.filter((rule) => {
      if (statusFilter === "on" && !rule.enabled) return false;
      if (statusFilter === "off" && rule.enabled) return false;
      if (quickFilter === "payments" && groupOf(rule) !== "payments")
        return false;
      if (quickFilter === "saas" && groupOf(rule) !== "saas") return false;
      if (quickFilter === "bundles" && groupOf(rule) !== "bundles")
        return false;
      if (filterStage !== "all" && stageOf(rule) !== filterStage) return false;
      if (filterGroup !== "all" && groupOf(rule) !== filterGroup) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay =
          `${rule.label} ${rule.rule_key} ${rule.category} ${String(rule.metadata?.description || "")} ${String(rule.metadata?.price_hint || "")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rules, filterStage, filterGroup, quickFilter, query, statusFilter]);

  const grouped = useMemo(() => {
    const map = new Map<string, DraftRule[]>();
    for (const rule of filtered) {
      const key = groupOf(rule);
      const list = map.get(key) || [];
      list.push(rule);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label),
      );
    }
    return [...map.entries()].sort((a, b) => {
      const ai = GROUP_ORDER.indexOf(a[0]);
      const bi = GROUP_ORDER.indexOf(b[0]);
      return (
        (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi) ||
        a[0].localeCompare(b[0])
      );
    });
  }, [filtered]);

  const patchLocal = (ruleKey: string, next: DraftRule) => {
    setRules((prev) =>
      prev.map((rule) => (rule.rule_key === ruleKey ? next : rule)),
    );
  };

  const saveRule = async (rule: DraftRule) => {
    if (operation.current) return;
    operation.current = true;
    try {
      setSavingKey(rule.rule_key);
      const saved = await revenueManagementService.updateRulePricing(rule);
      toast.success(`${rule.label} saved.`);
      patchLocal(rule.rule_key, { ...saved, dirty: false });
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to save avenue pricing.",
      );
    } finally {
      operation.current = false;
      setSavingKey(null);
    }
  };

  const toggleRule = async (rule: DraftRule, enabled: boolean) => {
    if (operation.current) return;
    operation.current = true;
    try {
      setSavingKey(rule.rule_key);
      const saved = await revenueManagementService.setRuleEnabled(
        rule.rule_key,
        enabled,
      );
      toast.success(`${rule.label} ${enabled ? "enabled" : "disabled"}.`);
      setRules((current) =>
        current.map((item) =>
          item.rule_key === rule.rule_key
            ? { ...item, enabled: saved.enabled, updated_at: saved.updated_at }
            : item,
        ),
      );
    } catch (error) {
      console.error(error);
      toast.error("Unable to update toggle.");
    } finally {
      operation.current = false;
      setSavingKey(null);
    }
  };

  const bulkSetStage = async (stage: string, enabled: boolean) => {
    if (operation.current) return;
    if (rules.some((rule) => rule.dirty)) {
      toast.error(
        "Save your price changes before changing a group of avenues.",
      );
      return;
    }
    const targets = rules.filter(
      (rule) => stageOf(rule) === stage && rule.enabled !== enabled,
    );
    if (targets.length === 0) {
      toast.message(
        `No ${stage} streams to ${enabled ? "enable" : "disable"}.`,
      );
      return;
    }
    const ok = window.confirm(
      `${enabled ? "Enable" : "Disable"} ${targets.length} “${stage}” avenue(s)? This saves your choices immediately.`,
    );
    if (!ok) return;
    operation.current = true;
    try {
      setBulkBusy(true);
      for (const rule of targets) {
        const saved = await revenueManagementService.setRuleEnabled(
          rule.rule_key,
          enabled,
        );
        setRules((current) =>
          current.map((item) =>
            item.rule_key === rule.rule_key
              ? {
                  ...item,
                  enabled: saved.enabled,
                  updated_at: saved.updated_at,
                }
              : item,
          ),
        );
      }
      toast.success(
        `${enabled ? "Enabled" : "Disabled"} ${targets.length} ${stage} stream(s).`,
      );
    } catch (error) {
      console.error(error);
      toast.error(
        "The group update stopped. Completed changes are shown; remaining avenues were left unchanged.",
      );
    } finally {
      operation.current = false;
      setBulkBusy(false);
    }
  };

  const enabledCount = rules.filter((r) => r.enabled).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Revenue avenues
        </h1>
        <p className="text-sm text-muted-foreground mt-1 max-w-3xl">
          Choose which revenue avenues BaytMiftah uses. Each switch saves
          immediately; prices are saved separately. All avenues remain available
          here, including subscriptions, fees, commissions, services, credits
          and bundles. Enabling an avenue does not set up its payment provider
          or recurring billing.
        </p>
        <Button
          className="mt-3"
          variant="outline"
          size="sm"
          disabled={loading || bulkBusy || savingKey !== null}
          onClick={() => {
            if (
              rules.some((rule) => rule.dirty) &&
              !window.confirm(
                "Reload revenue avenues and discard unsaved price edits?",
              )
            )
              return;
            void load();
          }}
        >
          Refresh avenues
        </Button>
      </div>

      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Badge variant="success">{enabledCount} ON</Badge>
          <Badge variant="secondary">{rules.length - enabledCount} OFF</Badge>
          <span className="text-muted-foreground">
            {rules.length} revenue avenues
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", "All"],
              ["payments", "Payments only"],
              ["saas", "SaaS"],
              ["bundles", "Bundles"],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              size="sm"
              variant={quickFilter === id ? "gradient" : "outline"}
              onClick={() => {
                setQuickFilter(id);
                if (id !== "all") setFilterGroup("all");
              }}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={bulkBusy || loading || savingKey !== null || loadError}
            onClick={() => void bulkSetStage("now", true)}
          >
            Enable all Now-stage
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={bulkBusy || loading || savingKey !== null || loadError}
            onClick={() => void bulkSetStage("later", false)}
          >
            Disable all Later
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={bulkBusy || loading || savingKey !== null || loadError}
            onClick={() => void bulkSetStage("not_now", false)}
          >
            Disable all Not now
          </Button>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Input
            label="Search"
            placeholder="Sale fee, estate, WhatsApp…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div>
            <label
              htmlFor="revenue-status-filter"
              className="text-xs text-muted-foreground block mb-1"
            >
              Status
            </label>
            <NativeSelectControl
              id="revenue-status-filter"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="w-full"
            >
              <option value="all">All avenues</option>
              <option value="on">Enabled only</option>
              <option value="off">Disabled only</option>
            </NativeSelectControl>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">
              Stage
            </label>
            <NativeSelectControl
              className="w-full rounded-lg border border-border px-3 py-2"
              value={filterStage}
              onChange={(event) => setFilterStage(event.target.value)}
            >
              <option value="all">All stages</option>
              {STAGE_ORDER.map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
            </NativeSelectControl>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">
              Group
            </label>
            <NativeSelectControl
              className="w-full rounded-lg border border-border px-3 py-2"
              value={filterGroup}
              onChange={(event) => {
                setFilterGroup(event.target.value);
                if (event.target.value !== "all") setQuickFilter("all");
              }}
            >
              <option value="all">All groups</option>
              {Object.entries(GROUP_LABELS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </NativeSelectControl>
          </div>
        </div>
      </Card>

      {loading ? (
        <Card className="p-8 text-sm text-muted-foreground" role="status">
          Loading revenue avenues…
        </Card>
      ) : loadError ? (
        <Card className="p-8 space-y-3">
          <p role="alert">
            Revenue avenues could not be loaded. Your settings have not changed.
          </p>
          <Button variant="outline" onClick={() => void load()}>
            Retry loading avenues
          </Button>
        </Card>
      ) : grouped.length === 0 ? (
        <Card className="p-8 text-sm text-muted-foreground">
          {rules.length
            ? "No revenue avenues match these filters."
            : "No revenue avenues have been configured yet."}
        </Card>
      ) : (
        grouped.map(([group, list]) => (
          <section key={group} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">
                {GROUP_LABELS[group] || group}
              </h2>
              <span className="text-xs text-muted-foreground">
                {list.filter((r) => r.enabled).length}/{list.length} on
              </span>
            </div>
            <div className="space-y-3">
              {list.map((rule) => (
                <CatalogRow
                  key={rule.rule_key}
                  rule={rule}
                  saving={savingKey !== null || bulkBusy}
                  onChange={(next) => patchLocal(rule.rule_key, next)}
                  onSave={() => {
                    const latest =
                      rules.find((r) => r.rule_key === rule.rule_key) || rule;
                    void saveRule(latest);
                  }}
                  onToggle={(enabled) => {
                    const latest =
                      rules.find((r) => r.rule_key === rule.rule_key) || rule;
                    void toggleRule(latest, enabled);
                  }}
                />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
