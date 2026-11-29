import { beforeEach, describe, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({
  update: vi.fn(),
  eq: vi.fn(),
  select: vi.fn(),
  single: vi.fn(),
}));
vi.mock("./supabase", () => ({ supabase: { from: () => api } }));
import {
  revenueManagementService,
  type RevenueRule,
} from "./revenue-management.service";
describe("revenue price and switch writes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.update.mockReturnValue(api);
    api.eq.mockReturnValue(api);
    api.select.mockReturnValue(api);
    api.single.mockResolvedValue({
      data: {
        id: "id",
        rule_key: "rule",
        enabled: false,
        metadata: {},
        applies_to: {},
        updated_at: "new",
      },
      error: null,
    });
  });
  it("updates prices without overwriting the enabled state, and rejects stale edits", async () => {
    const rule = {
      id: "id",
      rule_key: "rule",
      enabled: true,
      fee_type: "fixed",
      fee_value: 20,
      currency: "GHS",
      min_fee: null,
      max_fee: null,
      fee_value_secondary: null,
      updated_at: "old",
    } as RevenueRule;
    await revenueManagementService.updateRulePricing(rule);
    expect(api.update.mock.calls[0][0]).not.toHaveProperty("enabled");
    expect(api.eq).toHaveBeenCalledWith("updated_at", "old");
    api.single.mockResolvedValue({
      data: null,
      error: new Error("no matching row"),
    });
    await expect(
      revenueManagementService.updateRulePricing(rule),
    ).rejects.toThrow(/changed/);
  });
  it("writes only availability and the timestamp when switching an avenue", async () => {
    await revenueManagementService.setRuleEnabled("rule", false);
    expect(Object.keys(api.update.mock.calls[0][0]).sort()).toEqual([
      "enabled",
      "updated_at",
    ]);
    expect(api.eq).toHaveBeenCalledWith("rule_key", "rule");
  });
});
