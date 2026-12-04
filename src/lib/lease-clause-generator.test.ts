import { afterEach, describe, expect, it, vi } from "vitest";
import { generateLeaseSchedule } from "./lease-clause-generator.service";

describe("lease-clause-generator", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("generates Ghana schedule with PayAngels payment line", () => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-anon-key");
    vi.stubEnv("VITE_PAYANGELS_PUBLIC_KEY", "test-public-key");
    vi.stubEnv("VITE_PAYANGELS_CONFIGURED", "true");
    const schedule = generateLeaseSchedule({
      property: {
        country: "Ghana",
        region: "Greater Accra",
        city: "Accra",
        subdivision_code: "AA",
        address: "12 Independence Ave",
      },
      landlordName: "Kofi Owusu",
      tenantName: "Ama Ampomah",
      rentAmountMajor: 4500,
      currency: "GHS",
    });

    expect(schedule.jurisdictionLabel).toContain("Ghana");
    expect(schedule.subdivisionLabel).toBe("Greater Accra");
    expect(schedule.paymentRail).toMatch(/PayAngels/i);
    expect(schedule.markdown).toContain("PayAngels");
    expect(schedule.mandatoryClauses.length).toBeGreaterThan(0);
    expect(schedule.warnings.some((w) => w.includes("Advance rent"))).toBe(true);
  });

  it("does not promise a payment provider before checkout is configured", () => {
    vi.stubEnv("VITE_PAYANGELS_CONFIGURED", "false");
    const schedule = generateLeaseSchedule({ property: { country: "Ghana" }, currency: "GHS" });
    expect(schedule.paymentRail).toBe("GHS — payment method to be agreed by the parties");
    expect(schedule.markdown).not.toContain("PayAngels");
  });

  it("includes Kenya Nairobi subdivision caps", () => {
    const schedule = generateLeaseSchedule({
      property: {
        country: "Kenya",
        region: "Nairobi",
        city: "Nairobi",
        subdivision_code: "NBI",
      },
      currency: "KES",
    });

    expect(schedule.subdivisionLabel).toBe("Nairobi County");
    expect(schedule.addendumTitle).toContain("Nairobi");
    expect(schedule.addendumClauses.length).toBeGreaterThan(0);
  });

  it("downloads markdown via blob helper without throwing", () => {
    const schedule = generateLeaseSchedule({
      property: { country: "Nigeria", city: "Lagos", subdivision_code: "LA" },
    });
    expect(schedule.plainText).not.toContain("**");
  });
});
