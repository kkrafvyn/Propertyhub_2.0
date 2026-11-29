import { HttpError } from "./http.ts";
import * as arkesel from "./arkesel.ts";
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
  if (provider !== "sasusync" && provider !== "arkesel") {
    throw new HttpError(503, "SMS provider configuration needs attention");
  }
  return provider;
}
export function isSmsConfigured() {
  return smsProvider() === "sasusync"
    ? Boolean(
      Deno.env.get("SASUSYNC_API_KEY")?.trim() &&
        Deno.env.get("SASUSYNC_SENDER_ID")?.trim(),
    )
    : Boolean(Deno.env.get("ARKESEL_API_KEY")?.trim());
}
export function sendSms(params: arkesel.SendSmsParams) {
  return smsProvider() === "sasusync"
    ? sendSasuSyncSms(params)
    : arkesel.sendSms(params);
}
export function sendOtp(params: arkesel.SendOtpParams) {
  return smsProvider() === "sasusync"
    ? sendSasuSyncOtp(params)
    : arkesel.sendOtp(params);
}
export function verifyOtp(params: arkesel.VerifyOtpParams) {
  return smsProvider() === "sasusync"
    ? verifySasuSyncOtp(params)
    : arkesel.verifyOtp(params);
}
