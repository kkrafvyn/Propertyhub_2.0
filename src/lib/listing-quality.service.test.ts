import { expect, it, vi } from "vitest";
vi.mock("./supabase", () => ({supabase:{}}));
import { listingQualityService } from "./listing-quality.service";
it("does not claim WhatsApp is ready when its setting is missing", () => {
  const unknown = listingQualityService.evaluate({}).checks.find(check=>check.key==="whatsapp_contact")!;
  expect(unknown.score).toBe(0);
  expect(unknown.status).toBe("warning");
  expect(unknown.details).toContain("not been confirmed");
  expect(listingQualityService.evaluate({whatsappEnabled:true}).checks.find(check=>check.key==="whatsapp_contact")!.score).toBe(5);
});
it.each([NaN,-50,200])("bounds a malformed location confidence (%s) without corrupting the quality score", confidence => {
  const report = listingQualityService.evaluate({locationConfidence:confidence});
  expect(Number.isFinite(report.score)).toBe(true);
  expect(report.score).toBeGreaterThanOrEqual(0);
  for (const check of report.checks) {
    expect(check.score).toBeGreaterThanOrEqual(0);
    expect(check.score).toBeLessThanOrEqual(check.maxScore);
  }
});
