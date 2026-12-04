import type React from "react";
import { X } from "lucide-react";
import { NativeSelectControl } from "../ui/NativeSelect";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Input } from "../ui/Input";
import { useTranslation } from "../../i18n/LocaleContext";
import { GHANA_REGIONS } from "../../../lib/ghana-regions";

export type SearchFilters = {
  priceMin: string;
  priceMax: string;
  bedrooms: string;
  bathrooms: string;
  propertyType: string;
  listingType: string;
  agency: string;
  region: string;
  sort: string;
  verifiedOnly: boolean;
  featuredOnly: boolean;
  amenities: string[];
};


type SearchFiltersPanelProps = {
  filters: SearchFilters;
  setFilters: React.Dispatch<React.SetStateAction<SearchFilters>>;
  onApply: () => void;
  onClear: () => void;
  onClose?: () => void;
};

export function SearchFiltersPanel({
  filters,
  setFilters,
  onApply,
  onClear,
  onClose,
}: SearchFiltersPanelProps) {
  const { t } = useTranslation();

  return (
    <Card className="desktop-filters-panel search-filters-panel sticky top-28 max-h-[calc(100vh-8rem)] overflow-hidden p-0 border-surface-border/80">
      {/* Filter panel header */}
      <div className="search-filters-header flex shrink-0 items-center justify-between gap-3 border-b border-surface-border bg-surface p-5">
        <div>
          <h3 className="text-lg font-semibold text-ink">{t("searchPage.filters")}</h3>
          <p className="text-xs text-ink-muted mt-0.5">Refine your property search</p>
        </div>
        {onClose ? (
          <button
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-surface-border text-ink hover:bg-surface-hover"
            type="button"
            aria-label={t("searchPage.closeFilters")}
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <div className="search-filters-body min-h-0 flex-1 overflow-y-auto p-5 space-y-5">
        <div>
          <label className="mb-2 block text-xs font-black text-ink-muted uppercase tracking-[0.12em]">{t("searchPage.listingType")}</label>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ["rental", "rent"],
                ["sale", "buy"],
                ["lease", "lease"],
                ["short_stay", "stay"],
              ] as const
            ).map(([value, labelKey]) => (
              <button
                key={value}
                type="button"
                aria-pressed={filters.listingType === value}
                onClick={() => setFilters({ ...filters, listingType: value })}
                className={`rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                  filters.listingType === value
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-subtle text-ink-secondary hover:bg-surface-hover hover:text-ink border border-transparent hover:border-surface-border"
                }`}
              >
                {t(`searchPage.${labelKey}`)}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-surface-border pt-5">
          <label className="mb-2 block text-xs font-black text-ink-muted uppercase tracking-[0.12em]" htmlFor="region-filter">
            {t("searchPage.region")}
          </label>
          <NativeSelectControl
            id="region-filter"
            value={filters.region || "all"}
            onChange={(e) => setFilters({ ...filters, region: e.target.value })}
            className="w-full rounded-xl border border-surface-border bg-surface-subtle px-3 py-2.5 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition"
          >
            <option value="all">{t("searchPage.allRegions")}</option>
            {GHANA_REGIONS.map((region) => (
              <option key={region.code} value={region.code}>
                {region.label}
              </option>
            ))}
          </NativeSelectControl>
        </div>

        <div>
          <label className="mb-2 block text-xs font-black text-ink-muted uppercase tracking-[0.12em]" htmlFor="sort-filter">
            {t("searchPage.sortBy")}
          </label>
          <NativeSelectControl
            id="sort-filter"
            value={filters.sort || "newest"}
            onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
            className="w-full rounded-xl border border-surface-border bg-surface-subtle px-3 py-2.5 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition"
          >
            <option value="newest">{t("searchPage.newest")}</option>
            <option value="price_asc">{t("searchPage.priceAsc")}</option>
            <option value="price_desc">{t("searchPage.priceDesc")}</option>
            <option value="featured">{t("searchPage.featured")}</option>
          </NativeSelectControl>
        </div>

        <fieldset className="border-t border-surface-border pt-5">
          <legend className="pt-4 text-xs font-semibold text-ink">Amenities</legend>
          <p className="mt-1 text-xs text-ink-muted">Only properties that explicitly list these features.</p>
          {[["parking", "Parking"], ["furnished", "Furnished"], ["pets allowed", "Pets allowed"]].map(([value, label]) => <label key={value} className="flex min-h-11 items-center gap-3 text-sm text-ink">
            <input type="checkbox" checked={filters.amenities.includes(value)} onChange={(event) => setFilters({ ...filters, amenities: event.target.checked ? [...filters.amenities, value] : filters.amenities.filter((item) => item !== value) })} />{label}
          </label>)}
        </fieldset>
        <div className="border-t border-surface-border pt-5 space-y-2.5">
          <label className="block text-xs font-black text-ink-muted uppercase tracking-[0.12em] mb-2">Quick Filters</label>
          <label className="flex items-center gap-3 text-xs text-ink cursor-pointer group">
            <div className={`w-8 h-4.5 rounded-full border-2 transition-all flex items-center px-0.5 ${
              filters.verifiedOnly ? "bg-emerald-500 border-emerald-500" : "border-surface-border bg-surface-subtle"
            }`}>
              <div className={`w-3 h-3 rounded-full bg-white shadow transition-all ${
                filters.verifiedOnly ? "translate-x-3.5" : "translate-x-0"
              }`} />
            </div>
            <input
              type="checkbox"
              checked={filters.verifiedOnly}
              onChange={(event) => setFilters({ ...filters, verifiedOnly: event.target.checked })}
              className="sr-only"
            />
            <span className="group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">{t("searchPage.verifiedOnly")}</span>
          </label>
          <label className="flex items-center gap-3 text-xs text-ink cursor-pointer group">
            <div className={`w-8 h-4.5 rounded-full border-2 transition-all flex items-center px-0.5 ${
              filters.featuredOnly ? "bg-amber-500 border-amber-500" : "border-surface-border bg-surface-subtle"
            }`}>
              <div className={`w-3 h-3 rounded-full bg-white shadow transition-all ${
                filters.featuredOnly ? "translate-x-3.5" : "translate-x-0"
              }`} />
            </div>
            <input
              type="checkbox"
              checked={filters.featuredOnly}
              onChange={(event) => setFilters({ ...filters, featuredOnly: event.target.checked })}
              className="sr-only"
            />
            <span className="group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">{t("searchPage.featuredOnly")}</span>
          </label>
        </div>

        <div className="border-t border-surface-border pt-5">
          <label className="mb-2 block text-xs font-black text-ink-muted uppercase tracking-[0.12em]">{t("searchPage.priceRange")}</label>
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="number"
              min={0}
              inputMode="decimal"
              aria-label="Minimum price"
              placeholder={t("searchPage.min")}
              value={filters.priceMin}
              onChange={(e) => setFilters({ ...filters, priceMin: e.target.value })}
              className="text-xs"
            />
            <Input
              type="number"
              min={0}
              inputMode="decimal"
              aria-label="Maximum price"
              placeholder={t("searchPage.max")}
              value={filters.priceMax}
              onChange={(e) => setFilters({ ...filters, priceMax: e.target.value })}
              className="text-xs"
            />
          </div>
        </div>

        <div className="border-t border-surface-border pt-5">
          <label className="mb-2 block text-xs font-black text-ink-muted uppercase tracking-[0.12em]" htmlFor="property-type-filter">
            {t("searchPage.propertyType")}
          </label>
          <NativeSelectControl
            id="property-type-filter"
            value={filters.propertyType}
            onChange={(e) => setFilters({ ...filters, propertyType: e.target.value })}
            className="w-full rounded-xl border border-surface-border bg-surface-subtle px-3 py-2.5 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition"
          >
            <option value="all">{t("searchPage.allTypes")}</option>
            <option value="apartment">{t("searchPage.propertyTypes.apartment")}</option>
            <option value="house">{t("searchPage.propertyTypes.house")}</option>
            <option value="office">{t("searchPage.propertyTypes.office")}</option>
            <option value="commercial">{t("searchPage.propertyTypes.commercial")}</option>
            <option value="land">{t("searchPage.propertyTypes.land")}</option>
          </NativeSelectControl>
        </div>

        <div className="border-t border-surface-border pt-5">
          <label className="mb-2 block text-xs font-black text-ink-muted uppercase tracking-[0.12em]">{t("searchPage.bedrooms")}</label>
          <div className="grid grid-cols-5 gap-1.5">
            {["Any", "1", "2", "3", "4+"].map((bed) => (
              <button
                key={bed}
                type="button"
                aria-pressed={(filters.bedrooms || "Any") === bed}
                onClick={() => setFilters({ ...filters, bedrooms: bed === "Any" ? "" : bed })}
                className={`rounded-xl px-2 py-2 text-xs font-semibold transition-all ${
                  (filters.bedrooms || "Any") === bed
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-subtle text-ink-secondary hover:bg-surface-hover hover:text-ink border border-transparent hover:border-surface-border"
                }`}
              >
                {bed === "Any" ? t("filters.any") : bed}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-surface-border pt-5">
          <label className="mb-2 block text-xs font-black text-ink-muted uppercase tracking-[0.12em]">{t("searchPage.bathrooms")}</label>
          <div className="grid grid-cols-5 gap-1.5">
            {["Any", "1", "2", "3", "4+"].map((bath) => (
              <button
                key={bath}
                type="button"
                aria-pressed={(filters.bathrooms || "Any") === bath}
                onClick={() => setFilters({ ...filters, bathrooms: bath === "Any" ? "" : bath })}
                className={`rounded-xl px-2 py-2 text-xs font-semibold transition-all ${
                  (filters.bathrooms || "Any") === bath
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-subtle text-ink-secondary hover:bg-surface-hover hover:text-ink border border-transparent hover:border-surface-border"
                }`}
              >
                {bath === "Any" ? t("filters.any") : bath}
              </button>
            ))}
          </div>
        </div>

      </div>
        <div className="search-filters-footer shrink-0 border-t border-surface-border bg-surface">
          <Button className="min-h-12 text-sm" size="lg" onClick={onApply}>
            {t("searchPage.applyFilters")}
          </Button>
          <Button variant="outline" className="min-h-12 text-sm" size="sm" onClick={onClear}>
            {t("searchPage.clearFilters")}
          </Button>
        </div>
    </Card>
  );
}
