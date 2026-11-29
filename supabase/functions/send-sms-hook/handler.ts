import { sendSasuSyncSms } from "../_shared/sasusync.ts";
import { HttpError } from "../_shared/http.ts";

export type HookPayload = {
  user?: { id?: string; phone?: string };
  sms?: { otp?: string };
};
type Dependencies = {
  verify: (body: string, headers: Record<string, string>) => HookPayload;
  send?: typeof sendSasuSyncSms;
};

export async function handleSendSmsHook(
  req: Request,
  { verify, send = sendSasuSyncSms }: Dependencies,
) {
  const reply = (status: number, message?: string) =>
    new Response(
      JSON.stringify(message ? { error: { http_code: status, message } } : {}),
      {
        status,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
  if (req.method !== "POST") return reply(405, "Method not allowed");
  if (Number(req.headers.get("content-length") || 0) > 65536) {
    return reply(413, "Payload too large");
  }
  const raw = await req.text();
  if (raw.length > 65536) return reply(413, "Payload too large");
  let payload: HookPayload;
  try {
    payload = verify(raw, Object.fromEntries(req.headers));
  } catch {
    return reply(401, "Invalid SMS hook signature");
  }
  const eventId = req.headers.get("webhook-id");
  if (
    !eventId || eventId.length > 180 || !payload?.user?.id ||
    !payload.user.phone || !/^\d{4,10}$/.test(payload?.sms?.otp || "")
  ) return reply(400, "Invalid SMS hook payload");
  try {
    // Supabase owns code creation, expiry, replay prevention and session issuance.
    // Do not replace its OTP with a separately generated provider OTP.
    const result = await send({
      to: payload.user.phone,
      message: `Your BaytMiftah verification code is ${
        payload.sms!.otp
      }. Do not share this code.`,
      authentication: true,
      idempotencyKey: `auth-${eventId}`,
    });
    if (!result.sent || result.simulated) {
      return reply(503, "SMS authentication requires live delivery");
    }
    return reply(200);
  } catch (error) {
    return reply(
      error instanceof HttpError ? error.status : 503,
      "Unable to send verification SMS. Please try again later.",
    );
  }
}
