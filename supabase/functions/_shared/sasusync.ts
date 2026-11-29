import { HttpError } from "./http.ts";
import type {
  SendOtpParams,
  SendOtpResult,
  SendSmsParams,
  SendSmsResult,
  VerifyOtpParams,
  VerifyOtpResult,
} from "./arkesel.ts";

const BASE = "https://sms.sasusync.com";
// Auth hooks have a short execution budget; leave time to return a clear error.
const TIMEOUT_MS = 4000;

export function normaliseSasuSyncPhone(phone: string): string {
  if (typeof phone !== "string") throw new HttpError(400, "Enter a valid phone number with country code");
  const trimmed = phone.trim();
  if (!/^[+\d\s().-]+$/.test(trimmed)) {
    throw new HttpError(400, "Enter a valid phone number with country code");
  }
  let digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10 && digits.startsWith("0")) {
    digits = `233${digits.slice(1)}`;
  }
  if (!/^[1-9]\d{7,14}$/.test(digits)) {
    throw new HttpError(400, "Enter a valid phone number with country code");
  }
  if (digits.startsWith("233") && digits.length !== 12) {
    throw new HttpError(400, "Enter a valid Ghana phone number");
  }
  return digits.startsWith("233") ? digits : `+${digits}`;
}

function credentials() {
  const key = Deno.env.get("SASUSYNC_API_KEY")?.trim();
  const sender = Deno.env.get("SASUSYNC_SENDER_ID")?.trim();
  if (!key || !sender) {
    throw new HttpError(503, "SMS verification is not configured yet");
  }
  if (!/^[A-Za-z0-9 ]{1,11}$/.test(sender)) {
    throw new HttpError(503, "SMS sender configuration needs attention");
  }
  return { key, sender };
}

async function request(
  path: string,
  payload: Record<string, unknown>,
  idempotencyKey?: string,
) {
  const { key } = credentials();
  if (
    idempotencyKey &&
    (idempotencyKey.length > 255 || /[\r\n]/.test(idempotencyKey))
  ) throw new HttpError(400, "Invalid message reference");
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: {
        "X-API-Key": key,
        "Content-Type": "application/json",
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // No automatic retry: a timeout can happen after a billable send was accepted.
    throw new HttpError(
      503,
      "SMS provider could not confirm the request. Wait before trying again.",
    );
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 429) {
      throw new HttpError(
        429,
        "A code is already pending or too many requests were made. Wait before requesting another.",
      );
    }
    if (response.status === 402) {
      throw new HttpError(
        503,
        "SMS verification is temporarily unavailable. Please contact support.",
      );
    }
    if (response.status === 400 || response.status === 422) {
      throw new HttpError(
        400,
        "The SMS request could not be accepted. Check the number and try again.",
      );
    }
    throw new HttpError(
      503,
      "SMS provider could not accept the request. Please try again later.",
    );
  }
  if (!data || data.success !== true) {
    throw new HttpError(503, "SMS provider did not confirm the request");
  }
  return data as Record<string, any>;
}

export async function sendSasuSyncSms(
  params: SendSmsParams & { idempotencyKey?: string; authentication?: boolean },
): Promise<SendSmsResult> {
  const { sender } = credentials();
  const numbers = (Array.isArray(params.to) ? params.to : [params.to]).map(
    normaliseSasuSyncPhone,
  );
  const recipients = [...new Set(numbers)];
  if (
    !recipients.length || recipients.length > 10 || !params.message?.trim() ||
    params.message.length > 650
  ) {
    throw new HttpError(
      400,
      "SMS needs a message of up to 650 characters and one to ten recipients",
    );
  }
  const sandbox = Deno.env.get("SASUSYNC_SANDBOX") === "true";
  if (sandbox && params.authentication) {
    throw new HttpError(
      503,
      "Phone verification is unavailable in SMS sandbox mode",
    );
  }
  const data = await request(sandbox ? "/smssandbox/v1/send" : "/api/v1/send", {
    sender,
    recipients,
    message: params.message,
  }, params.idempotencyKey);
  const reference = data.data?.task_id ?? data.data?.job_id;
  if (typeof reference !== "string" || !reference) {
    throw new HttpError(503, "SMS provider acceptance could not be confirmed");
  }
  return {
    sent: !sandbox,
    simulated: sandbox,
    reference,
    status: sandbox ? "simulated" : String(data.data?.status || "queued"),
    recipients: recipients.length,
  };
}

export async function sendSasuSyncOtp(
  params: SendOtpParams,
): Promise<SendOtpResult> {
  const { sender } = credentials();
  if (Deno.env.get("SASUSYNC_SANDBOX") === "true") {
    throw new HttpError(
      503,
      "Phone verification is unavailable in SMS sandbox mode",
    );
  }
  const expiry = params.expiry ?? 5;
  const length = params.length ?? 6;
  if (
    !Number.isInteger(expiry) || expiry < 1 || expiry > 60 ||
    !Number.isInteger(length) || length < 4 || length > 8
  ) throw new HttpError(400, "Invalid verification code settings");
  const message = params.placeholder ||
    `Your BaytMiftah verification code is %otp_code%. Valid for ${expiry} minutes.`;
  if (!message.includes("%otp_code%") || message.length > 160) {
    throw new HttpError(400, "Invalid verification message");
  }
  const data = await request("/otp/generate", {
    number: normaliseSasuSyncPhone(params.to),
    sender_id: sender,
    message,
    medium: "sms",
    otp_type: params.type ?? "numeric",
    expiry,
    length,
  });
  if (!Number.isSafeInteger(data.otp_id) || data.otp_id < 1) {
    throw new HttpError(503, "SMS provider acceptance could not be confirmed");
  }
  return { sent: true, reference: String(data.otp_id) };
}

export async function verifySasuSyncOtp(
  params: VerifyOtpParams,
): Promise<VerifyOtpResult> {
  if (Deno.env.get("SASUSYNC_SANDBOX") === "true") {
    throw new HttpError(
      503,
      "Phone verification is unavailable in SMS sandbox mode",
    );
  }
  if (!/^[A-Za-z0-9]{4,8}$/.test(params.code)) {
    throw new HttpError(400, "Enter the code from your message");
  }
  const data = await request("/otp/verify", {
    number: normaliseSasuSyncPhone(params.to),
    code: params.code,
  });
  // A wrong/expired code is HTTP 200. Only the explicit boolean is authoritative.
  const messages: Record<string, string> = {
    verified: "Phone code verified",
    wrong_code: "That code is not correct",
    expired: "That code expired. Request a new code.",
    no_pending_code: "Request a new verification code",
    already_verified: "That code has already been used. Request a new code.",
  };
  return {
    valid: data.verified === true && data.reason === "verified",
    message: messages[String(data.reason)] || "Unable to verify that code",
  };
}
