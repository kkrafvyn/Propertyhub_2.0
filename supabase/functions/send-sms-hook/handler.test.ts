import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
let handle: typeof import("./handler.ts").handleSendSmsHook;
beforeAll(async () => {
  vi.stubGlobal("Deno", { env: { get: () => undefined } });
  handle = (await import("./handler.ts")).handleSendSmsHook;
});
afterAll(() => vi.unstubAllGlobals());
const request = () =>
  new Request("https://example.test/send-sms-hook", {
    method: "POST",
    headers: { "webhook-id": "delivery-123" },
    body: '{"signed":"payload"}',
  });
const payload = {
  user: { id: "user-1", phone: "233244123456" },
  sms: { otp: "654321" },
};
describe("signed Supabase SMS hook", () => {
  it("verifies the exact raw body before sending any authentication message", async () => {
    const verify = vi.fn(() => payload);
    const send = vi.fn().mockResolvedValue({
      sent: true,
      reference: "real-task",
    });
    const response = await handle(request(), { verify, send });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({});
    expect(verify).toHaveBeenCalledWith(
      '{"signed":"payload"}',
      expect.objectContaining({ "webhook-id": "delivery-123" }),
    );
    expect(send).toHaveBeenCalledWith({
      to: "233244123456",
      message:
        "Your BaytMiftah verification code is 654321. Do not share this code.",
      authentication: true,
      idempotencyKey: "auth-delivery-123",
    });
  });
  it("rejects unsigned/invalid and malformed payloads before provider access", async () => {
    const send = vi.fn();
    expect(
      (await handle(request(), {
        verify: () => {
          throw Error("bad signature");
        },
        send,
      })).status,
    ).toBe(401);
    expect(
      (await handle(request(), {
        verify: () => ({ user: payload.user }),
        send,
      })).status,
    ).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });
  it("never reports sandbox or uncertain delivery as a successful auth send", async () => {
    const send = vi.fn().mockResolvedValueOnce({ sent: false, simulated: true })
      .mockRejectedValueOnce(Error("secret provider body"));
    for (let i = 0; i < 2; i++) {
      const response = await handle(request(), { verify: () => payload, send });
      expect(response.status).toBe(503);
      expect(await response.text()).not.toContain("secret");
    }
  });
  it("refuses unrelated methods", async () => {
    const verify = vi.fn();
    expect(
      (await handle(new Request("https://example.test"), { verify })).status,
    ).toBe(405);
    expect(verify).not.toHaveBeenCalled();
  });
});
