import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import type { RevenueRule } from "../../../../lib/revenue-management.service";
const api = vi.hoisted(() => ({
  listRules: vi.fn(),
  setRuleEnabled: vi.fn(),
  updateRulePricing: vi.fn(),
}));
vi.mock("../../../../lib/revenue-management.service", () => ({
  revenueManagementService: api,
}));
import { RevenueCatalogEditor } from "./RevenueCatalogEditor";
const avenue = (key: string, enabled = false): RevenueRule => ({
  id: key,
  rule_key: key,
  label: key,
  category: "enterprise_pricing",
  enabled,
  fee_type: "fixed",
  fee_value: 100,
  fee_value_secondary: null,
  currency: "GHS",
  min_fee: null,
  max_fee: null,
  applies_to: {},
  metadata: { stage: "now" },
  effective_from: null,
  effective_until: null,
  sort_order: 1,
  updated_at: "2026-11-16T01:00:00Z",
});
const open = () =>
  render(
    <MemoryRouter>
      <RevenueCatalogEditor />
    </MemoryRouter>,
  );
describe("revenue avenue switches", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.listRules.mockResolvedValue([
      avenue("Enterprise"),
      avenue("Messaging", true),
    ]);
    api.setRuleEnabled.mockImplementation(async (key, enabled) => ({
      ...avenue(key, enabled),
      updated_at: "2026-11-16T02:00:00Z",
    }));
    api.updateRulePricing.mockImplementation(async (rule) => rule);
  });
  it("shows every returned avenue, with an individually named switch", async () => {
    api.listRules.mockResolvedValue(
      Array.from({ length: 67 }, (_, i) => avenue(`Avenue ${i}`)),
    );
    open();
    expect(await screen.findAllByRole("switch")).toHaveLength(67);
    expect(screen.getByText("67 revenue avenues")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Enterprise" }),
    ).toBeInTheDocument();
    expect(api.setRuleEnabled).not.toHaveBeenCalled();
  });
  it("persists a toggle without saving or discarding a draft price", async () => {
    const user = userEvent.setup();
    open();
    const row = await screen.findByRole("article", {
      name: "Enterprise revenue avenue",
    });
    await user.click(within(row).getByText("Edit price and billing details"));
    fireEvent.change(within(row).getByLabelText("Price"), {
      target: { value: "250" },
    });
    await user.click(within(row).getByRole("switch"));
    await waitFor(() => expect(within(row).getByRole("switch")).toBeChecked());
    expect(api.setRuleEnabled).toHaveBeenCalledWith("Enterprise", true);
    expect(api.updateRulePricing).not.toHaveBeenCalled();
    expect(within(row).getByLabelText("Price")).toHaveValue(250);
    await user.click(within(row).getByRole("button", { name: "Save price" }));
    await waitFor(() =>
      expect(api.updateRulePricing).toHaveBeenCalledWith(
        expect.objectContaining({
          fee_value: 250,
          enabled: true,
          updated_at: "2026-11-16T02:00:00Z",
        }),
      ),
    );
  });
  it("retains the last saved state when a toggle fails", async () => {
    api.setRuleEnabled.mockRejectedValue(new Error("denied"));
    open();
    const toggle = await screen.findByRole("switch", {
      name: "Use Enterprise",
    });
    await userEvent.click(toggle);
    await waitFor(() => expect(toggle).not.toBeDisabled());
    expect(toggle).not.toBeChecked();
  });
  it("prevents overlapping saves across rows and filters enabled choices", async () => {
    let finish!: (value: RevenueRule) => void;
    api.setRuleEnabled.mockReturnValue(
      new Promise<RevenueRule>((resolve) => {
        finish = resolve;
      }),
    );
    open();
    const toggle = await screen.findByRole("switch", {
      name: "Use Enterprise",
    });
    await userEvent.click(toggle);
    expect(
      screen.getByRole("switch", { name: "Use Messaging" }),
    ).toBeDisabled();
    fireEvent.click(toggle);
    expect(api.setRuleEnabled).toHaveBeenCalledTimes(1);
    finish(avenue("Enterprise", true));
    await waitFor(() => expect(toggle).not.toBeDisabled());
    await userEvent.selectOptions(screen.getByLabelText("Status"), "off");
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
    expect(
      screen.getByText("No revenue avenues match these filters."),
    ).toBeInTheDocument();
  });
  it("distinguishes loading failures from an empty catalog and supports retry", async () => {
    api.listRules.mockRejectedValueOnce(new Error("offline"));
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "could not be loaded",
    );
    expect(
      screen.queryByText("No revenue avenues have been configured yet."),
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Retry loading avenues" }),
    );
    expect(
      await screen.findByRole("switch", { name: "Use Enterprise" }),
    ).toBeInTheDocument();
  });

  it("shows the changes already saved if a group update stops midway", async () => {
    api.listRules.mockResolvedValue([avenue("Enterprise"), avenue("Messaging")]);
    api.setRuleEnabled.mockResolvedValueOnce(avenue("Enterprise", true)).mockRejectedValueOnce(new Error("denied"));
    const originalConfirm = window.confirm;
    window.confirm = vi.fn(() => true);
    try {
      open();
      await screen.findByRole("switch", {name:"Use Enterprise"});
      await userEvent.click(screen.getByRole("button", {name:"Enable all Now-stage"}));
      await waitFor(() => expect(api.setRuleEnabled).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.getByRole("switch", {name:"Use Enterprise"})).not.toBeDisabled());
      expect(screen.getByRole("switch", {name:"Use Enterprise"})).toBeChecked();
      expect(screen.getByRole("switch", {name:"Use Messaging"})).not.toBeChecked();
    } finally { window.confirm = originalConfirm; }
  });
});
