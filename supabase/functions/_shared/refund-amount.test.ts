import { describe, expect, it, vi } from "vitest";
import { parseRefundAmountToMinorUnits } from "./refund-amount";

vi.mock("./http.ts", () => ({
  HttpError: class extends Error { constructor(public status: number, message: string) { super(message); } },
}));

describe("refund amount validation", () => {
  it("converts currency exactly and supports an omitted full refund", () => {
    expect(parseRefundAmountToMinorUnits("19.99")).toBe(1999);
    expect(parseRefundAmountToMinorUnits(0.29)).toBe(29);
    expect(parseRefundAmountToMinorUnits("10.5")).toBe(1050);
    expect(parseRefundAmountToMinorUnits(undefined)).toBeNull();
  });
  it.each(["1abc", "1.001", "1e3", "-1", "0", 0, -1, NaN, Infinity, {}, true, "9007199254740992"])("rejects invalid or unsafe amounts: %s", amount => {
    expect(() => parseRefundAmountToMinorUnits(amount)).toThrow();
  });
});
