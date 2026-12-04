import { HttpError } from "./http.ts";
import type * as smsTypes from "./arkesel.ts";
import {
  sendSasuSyncOtp,
  sendSasuSyncSms,
  verifySasuSyncOtp,
} from "./sasusync.ts";
export type {
  SendOtpParams,
  SendOtpResult,
  SendSmsParams,
  SendSmsResult,
  VerifyOtpParams,
  VerifyOtpResult,
} from "./arkesel.ts";

export function smsProvider() {
  const provider = Deno.env.get("SMS_PROVIDER")?.trim().toLowerCase() ||
    "sasusync";
  if (provider !== "sasusync") {
    throw new HttpError(503, "Only SasuSync SMS is supported by this deployment");
  }
  return provider;
}
export function isSmsConfigured() {
  return Boolean(
    Deno.env.get("SASUSYNC_API_KEY")?.trim() &&
      Deno.env.get("SASUSYNC_SENDER_ID")?.trim(),
  );
}
export function sendSms(params: smsTypes.SendSmsParams) {
  smsProvider();
  return sendSasuSyncSms(params);
}
export function sendOtp(params: smsTypes.SendOtpParams) {
  smsProvider();
  return sendSasuSyncOtp(params);
}
export function verifyOtp(params: smsTypes.VerifyOtpParams) {
  smsProvider();
  return verifySasuSyncOtp(params);
}
