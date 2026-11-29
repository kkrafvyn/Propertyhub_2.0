import { HttpError } from "./http.ts";

export function parseRefundAmountToMinorUnits(amount: unknown): number | null {
  if (amount === undefined || amount === null || amount === "") return null;
  if (typeof amount !== "string" && typeof amount !== "number") {
    throw new HttpError(400, "Enter a positive refund amount with at most two decimal places");
  }
  const text = String(amount).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
    throw new HttpError(400, "Enter a positive refund amount with at most two decimal places");
  }
  const [whole, fractional = ""] = text.split(".");
  const minor = Number(whole) * 100 + Number(fractional.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor <= 0) {
    throw new HttpError(400, "Refund amount is outside the supported range");
  }
  return minor;
}
