import { corsHeaders, HttpError, jsonResponse } from "../_shared/http.ts";
import {
  getPropertyRefundSummary,
  recordInitiatedPropertyRefund,
} from "../_shared/refund-reconciliation.ts";
import { createPayangelsRefund } from "../_shared/payangels.ts";
import { requireOrgWorkspacePermission } from "../_shared/workspace-role-permissions.ts";
import { createAdminClient, requireAuthenticatedUser } from "../_shared/supabase.ts";

import { parseRefundAmountToMinorUnits } from "../_shared/refund-amount.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    const { user, userClient } = await requireAuthenticatedUser(authHeader);
    const requestBody = await req.json().catch(() => null);
    const transactionId =
      typeof requestBody?.transactionId === "string" ? requestBody.transactionId.trim() : "";
    const refundReason =
      typeof requestBody?.reason === "string" ? requestBody.reason.trim() : "";
    const customerNote =
      typeof requestBody?.customerNote === "string" ? requestBody.customerNote.trim() : "";
    const merchantNote =
      typeof requestBody?.merchantNote === "string" ? requestBody.merchantNote.trim() : "";

    if (!transactionId) {
      throw new HttpError(400, "transactionId is required");
    }

    if (!refundReason) {
      throw new HttpError(400, "reason is required");
    }

    const requestedAmountMinor = parseRefundAmountToMinorUnits(requestBody?.amount);
    const admin = createAdminClient();

    const { data: transaction, error: transactionError } = await admin
      .from("property_transactions")
      .select("id, provider_reference, amount_minor, refunded_amount_minor, status, organization_id, currency")
      .eq("id", transactionId)
      .maybeSingle();

    if (transactionError) {
      throw new HttpError(500, transactionError.message);
    }

    if (!transaction) {
      throw new HttpError(404, "Property transaction not found");
    }

    // Guest booking cancellations use cancel-short-stay-booking, which derives the
    // refundable amount from the server-owned booking policy. This generic endpoint
    // is deliberately finance-only so a payer cannot invent their own refund.
    const {error:platformDenied}=await userClient.rpc('admin_require_payment_access');
    if(platformDenied) {
    const access=await requireOrgWorkspacePermission(
      admin,
      user.id,
      transaction.organization_id,
      "finance:write",
    );
    if(access.role==='platform_admin')throw new HttpError(403,'Complete platform two-factor verification before issuing refunds');
    const {data:stepUp,error:stepUpError}=await userClient
      .from('privileged_step_up')
      .select('id')
      .eq('organization_id',transaction.organization_id)
      .eq('user_id',user.id)
      .eq('purpose','refund')
      .eq('target_resource_id',transaction.id)
      .eq('target_action','initiate_refund')
      .is('revoked_at',null)
      .gt('expires_at',new Date().toISOString())
      .maybeSingle();
    if(stepUpError||!stepUp)throw new HttpError(403,'Complete two-factor verification for this payment before issuing a refund');
    }

    if (!["success", "reversal_pending"].includes(transaction.status)) {
      throw new HttpError(400, "Only successful property payments can be refunded");
    }

    const refundSummary = await getPropertyRefundSummary(transaction.id);
    if (refundSummary.hasActiveRefund) {
      throw new HttpError(
        409,
        "This payment already has a refund in progress. Wait for it to finish first."
      );
    }

    const availableAmountMinor = Math.max(
      transaction.amount_minor - refundSummary.processedAmountMinor,
      0
    );

    if (availableAmountMinor <= 0) {
      throw new HttpError(400, "This payment has already been fully refunded");
    }

    const amountMinor = requestedAmountMinor ?? availableAmountMinor;

    if (amountMinor > availableAmountMinor) {
      throw new HttpError(400, "Refund amount cannot exceed the remaining refundable balance");
    }

    const shouldPassAmount =
      amountMinor < transaction.amount_minor || refundSummary.processedAmountMinor > 0;
    const payangelsRefund = await createPayangelsRefund({
      transaction: transaction.provider_reference,
      amount: shouldPassAmount ? amountMinor : undefined,
      currency: transaction.currency,
      customer_note: customerNote || refundReason,
      merchant_note: merchantNote || refundReason,
    });

    const result = await recordInitiatedPropertyRefund({
      transactionId: transaction.id,
      requestedByUserId: user.id,
      amountMinor,
      refundReason,
      customerNote: customerNote || refundReason,
      merchantNote: merchantNote || refundReason,
      payangelsRefund: payangelsRefund,
    });

    return jsonResponse(200, {
      transaction: result.transaction,
      refund: result.refund,
      refundableBalanceMinor: Math.max(
        result.transaction.amount_minor - result.transaction.refunded_amount_minor,
        0
      ),
    });
  } catch (error) {
    if (error instanceof HttpError) {
      return jsonResponse(error.status, { error: error.message });
    }

    console.error("initiate-payangels-refund error:", error);
    return jsonResponse(500, { error: "Unable to initiate refund" });
  }
});
