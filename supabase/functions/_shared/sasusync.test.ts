import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
const settings = new Map<string, string>();
const request = vi.fn();
let sms: typeof import("./sasusync.ts");
let provider: typeof import("./sms-provider.ts");
beforeAll(async () => {
  vi.stubGlobal("Deno", { env: { get: (key: string) => settings.get(key) } });
  sms = await import("./sasusync.ts");
  provider = await import("./sms-provider.ts");
});
beforeEach(() => {
  settings.clear();
  settings.set("SASUSYNC_API_KEY", "test-server-secret");
  settings.set("SASUSYNC_SENDER_ID", "BAYTMIFTAH");
  request.mockReset();
  vi.stubGlobal("fetch", request);
});
afterAll(() => vi.unstubAllGlobals());
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status });
describe("SasuSync SMS and OTP contract", () => {
  it("uses SasuSync by default and does not silently route charges elsewhere", () => {
    expect(provider.smsProvider()).toBe("sasusync");
    settings.set("SMS_PROVIDER", "unknown");
    expect(() => provider.smsProvider()).toThrow("SasuSync");
    settings.set("SMS_PROVIDER", "arkesel");
    expect(() => provider.smsProvider()).toThrow("SasuSync");
  });
  it("does not call an alternate provider when Arkesel is selected", async () => {
    settings.set("SMS_PROVIDER", "arkesel");
    expect(() =>
      provider.sendSms({ to: "0244123456", message: "Hello" })
    ).toThrow("SasuSync");
    expect(request).not.toHaveBeenCalled();
  });
  it("normalizes Ghana formats consistently and preserves international country codes", () => {
    expect(sms.normaliseSasuSyncPhone("024 412 3456")).toBe("233244123456");
    expect(sms.normaliseSasuSyncPhone("+233244123456")).toBe("233244123456");
    expect(sms.normaliseSasuSyncPhone("+447555834656")).toBe("+447555834656");
    expect(() => sms.normaliseSasuSyncPhone("233123")).toThrow();
    expect(() => sms.normaliseSasuSyncPhone("phone 0244123456")).toThrow();
  });
  it("sends server-authenticated SMS with an idempotency key and deduplicated recipients", async () => {
    request.mockResolvedValue(
      reply({ success: true, data: { task_id: "sms-task", status: "queued" } }),
    );
    expect(
      await sms.sendSasuSyncSms({
        to: ["0244123456", "+233244123456"],
        message: "Test message",
        idempotencyKey: "event-1",
      }),
    ).toMatchObject({
      sent: true,
      reference: "sms-task",
      recipients: 1,
      status: "queued",
    });
    const [url, init] = request.mock.calls[0];
    expect(url).toBe("https://sms.sasusync.com/api/v1/send");
    expect(init.headers).toMatchObject({
      "X-API-Key": "test-server-secret",
      "Idempotency-Key": "event-1",
    });
    expect(JSON.parse(init.body)).toEqual({
      sender: "BAYTMIFTAH",
      recipients: ["233244123456"],
      message: "Test message",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
  it("never fabricates provider acceptance when no task ID is returned", async () => {
    request.mockResolvedValue(
      reply({ success: true, data: { status: "queued" } }),
    );
    await expect(sms.sendSasuSyncSms({ to: "0244123456", message: "Hello" }))
      .rejects.toThrow("acceptance");
  });
  it("labels sandbox SMS as simulated and refuses authentication and OTP in sandbox", async () => {
    settings.set("SASUSYNC_SANDBOX", "true");
    request.mockResolvedValue(
      reply({ success: true, data: { task_id: "sandbox" } }),
    );
    expect(await sms.sendSasuSyncSms({ to: "0244123456", message: "Hello" }))
      .toMatchObject({ sent: false, simulated: true, status: "simulated" });
    expect(request.mock.calls[0][0]).toContain("/smssandbox/");
    await expect(
      sms.sendSasuSyncSms({
        to: "0244123456",
        message: "Code",
        authentication: true,
      }),
    ).rejects.toThrow("sandbox");
    await expect(sms.sendSasuSyncOtp({ to: "0244123456" })).rejects.toThrow(
      "sandbox",
    );
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("generates provider OTP with the documented fields and keeps its real reference", async () => {
    request.mockResolvedValue(reply({ success: true, otp_id: 4417 }));
    expect(await sms.sendSasuSyncOtp({ to: "0244123456" })).toEqual({
      sent: true,
      reference: "4417",
    });
    const [url, init] = request.mock.calls[0];
    expect(url).toBe("https://sms.sasusync.com/otp/generate");
    expect(JSON.parse(init.body)).toMatchObject({
      number: "233244123456",
      sender_id: "BAYTMIFTAH",
      otp_type: "numeric",
      medium: "sms",
      expiry: 5,
      length: 6,
    });
    expect(JSON.parse(init.body).message).toContain("%otp_code%");
  });
  it("does not treat HTTP 200, success or an already-used code as verification", async () => {
    for (
      const body of [{ success: true, verified: false, reason: "wrong_code" }, {
        success: true,
        verified: true,
        reason: "already_verified",
      }, { success: true }]
    ) {
      request.mockResolvedValueOnce(reply(body));
      expect(
        (await sms.verifySasuSyncOtp({ to: "0244123456", code: "123456" }))
          .valid,
      ).toBe(false);
    }
    request.mockResolvedValueOnce(
      reply({ success: true, verified: true, reason: "verified" }),
    );
    expect(
      (await sms.verifySasuSyncOtp({ to: "0244123456", code: "123456" })).valid,
    ).toBe(true);
  });
  it("does not expose provider response bodies, phone numbers, secrets or retry a timeout", async () => {
    request.mockResolvedValueOnce(
      reply({ detail: "test-server-secret 0244123456" }, 403),
    );
    await expect(sms.sendSasuSyncOtp({ to: "0244123456" })).rejects.toThrow(
      "Please try again later",
    );
    request.mockRejectedValueOnce(new Error("test-server-secret"));
    await expect(sms.sendSasuSyncOtp({ to: "0244123456" })).rejects.toThrow(
      "could not confirm",
    );
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("gives a safe pending-code error and rejects invalid settings before any send", async () => {
    request.mockResolvedValueOnce(reply({ detail: "One pending code" }, 429));
    await expect(sms.sendSasuSyncOtp({ to: "0244123456" })).rejects
      .toMatchObject({ status: 429 });
    await expect(sms.sendSasuSyncOtp({ to: "0244123456", expiry: 0 })).rejects
      .toThrow("settings");
    await expect(
      sms.sendSasuSyncOtp({ to: "0244123456", placeholder: "missing marker" }),
    ).rejects.toThrow("message");
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("fails closed when the key or approved sender is missing", async () => {
    settings.delete("SASUSYNC_API_KEY");
    expect(provider.isSmsConfigured()).toBe(false);
    await expect(sms.sendSasuSyncSms({ to: "0244123456", message: "Hello" }))
      .rejects.toMatchObject({ status: 503 });
    expect(request).not.toHaveBeenCalled();
  });
});
