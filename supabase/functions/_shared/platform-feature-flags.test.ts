import { expect, it, vi } from "vitest";
import { isPlatformFeatureEnabled } from "./platform-feature-flags";

function client(result: unknown, rejects = false) {
  const maybeSingle = rejects ? vi.fn().mockRejectedValue(result) : vi.fn().mockResolvedValue(result);
  return { from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }) };
}
it("keeps an explicitly disabled provider off and preserves a missing setting's default", async () => {
  expect(await isPlatformFeatureEnabled(client({data:{value:false}}),"feature_whatsapp_enabled")).toBe(false);
  expect(await isPlatformFeatureEnabled(client({data:null}),"feature_whatsapp_enabled")).toBe(true);
});
it("does not enable billable features when their settings cannot be read", async () => {
  expect(await isPlatformFeatureEnabled(client({data:null,error:new Error("database unavailable")}),"feature_whatsapp_enabled")).toBe(false);
  expect(await isPlatformFeatureEnabled(client(new Error("offline"),true),"feature_whatsapp_enabled")).toBe(false);
});
