/**

 * BaytMiftah SMS Gateway Client Service

 * Bridges client alerts, gate pass deliveries, and utility bills with the server-selected SMS provider.

 */

import { supabase } from "./supabase";

export interface SendSmsPayload {
  to: string | string[];

  message: string;

  organizationId?: string;

  passId?: string;

  invoiceId?: string;
}

export interface SendSmsResult {
  success: boolean;

  action: string;

  reference: string;

  recipients?: number;

  status?: string;

  simulated?: boolean;
}

export interface SendOtpResult {
  success: boolean;

  action: string;

  reference: string;
}

export interface VerifyOtpResult {
  action: string;

  valid: boolean;

  message: string;
}

export function normaliseGhanaPhoneForSms(phone: string): string {
  const digits = phone.replace(/\D/g, "");

  if (digits.startsWith("233")) return `+${digits}`;

  if (digits.startsWith("0")) return `+233${digits.slice(1)}`;

  return `+${digits}`;
}

export async function sendEstateSms(
  payload: SendSmsPayload,
): Promise<SendSmsResult> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const invocation = supabase.functions.invoke("send-sms", {
      body: {
        action: "send_sms",

        to: payload.to,

        message: payload.message,

        organizationId: payload.organizationId,

        passId: payload.passId,

        invoiceId: payload.invoiceId,
      },
    });

    const timeout = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(
        () =>
          reject(
            new Error(
              "SMS status is unknown. Check delivery history before sending again.",
            ),
          ),
        10000,
      );
    });

    const { data, error } = await Promise.race([invocation, timeout]);

    if (error) {
      throw new Error(error.message || "SMS dispatch failed");
    }

    if (data?.simulated) {
      throw new Error("SMS sandbox is enabled. No message was delivered.");
    }

    if (data?.success !== true || !data.reference) {
      throw new Error("The SMS provider did not confirm acceptance.");
    }

    return data as SendSmsResult;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export async function sendGatePassSms(
  visitorPhone: string,
  pinCode: string,
  estateName: string,
  passId?: string,
  organizationId?: string,
): Promise<SendSmsResult> {
  const message =
    `BaytMiftah Access: Your clearance PIN for ${estateName} is ${pinCode}. Show this at the gate.`;

  return sendEstateSms({
    to: visitorPhone,

    message,

    passId,

    organizationId,
  });
}

export function normalisePhoneForSms(phone: string): string {
  const trimmed = phone.trim();

  if (trimmed.startsWith("+")) return trimmed;

  const digits = trimmed.replace(/\D/g, "");

  if (
    digits.startsWith("233") || digits.startsWith("234") ||
    digits.startsWith("254")
  ) {
    return `+${digits}`;
  }

  if (digits.startsWith("0")) return `+233${digits.slice(1)}`;

  if (digits.length >= 10) return `+${digits}`;

  return trimmed;
}

export async function sendLeaseSigningSms(
  tenantPhone: string,
  documentName: string,
  signingUrl: string,
  organizationId?: string,
): Promise<SendSmsResult> {
  const shortName = documentName.length > 48
    ? `${documentName.slice(0, 45)}…`
    : documentName;

  const message =
    `BaytMiftah: Your lease "${shortName}" is ready to sign. Open: ${signingUrl}`;

  return sendEstateSms({
    to: normalisePhoneForSms(tenantPhone),

    message,

    organizationId,
  });
}

export async function sendUtilityBillSms(
  tenantPhone: string,
  amountGhs: number,
  period: string,
  invoiceId?: string,
  organizationId?: string,
): Promise<SendSmsResult> {
  const message =
    `BaytMiftah Utility Bill: Your ECG/Water bill for ${period} is GHS ${
      amountGhs.toFixed(2)
    }. Pay seamlessly via MoMo on your resident portal.`;

  return sendEstateSms({
    to: tenantPhone,

    message,

    invoiceId,

    organizationId,
  });
}

/** Estate verification only. Account sign-in uses the signed Supabase Auth SMS hook. */
export async function sendVerificationOtp(
  phone: string,
  organizationId: string,
  purpose = "gate clearance",
): Promise<SendOtpResult> {
  if (!organizationId) {
    throw new Error("An organization is required for estate verification.");
  }

  const { data, error } = await supabase.functions.invoke("send-sms", {
    body: {
      action: "send_otp",

      organizationId,

      to: phone,

      message:
        `Your BaytMiftah ${purpose} code is %otp_code%. Valid for 5 minutes.`,
    },
  });

  if (error) throw new Error(error.message);

  if (data?.success !== true || !data.reference) {
    throw new Error("The verification code could not be sent.");
  }

  return data as SendOtpResult;
}

export async function verifyVerificationOtp(
  phone: string,
  code: string,
  organizationId: string,
): Promise<VerifyOtpResult> {
  if (!organizationId) {
    throw new Error("An organization is required for estate verification.");
  }

  const { data, error } = await supabase.functions.invoke("send-sms", {
    body: {
      action: "verify_otp",

      organizationId,

      to: phone,

      code,
    },
  });

  if (error) throw new Error(error.message);

  if (typeof data?.valid !== "boolean") {
    throw new Error("Verification is unavailable. Please try again later.");
  }

  return data as VerifyOtpResult;
}
