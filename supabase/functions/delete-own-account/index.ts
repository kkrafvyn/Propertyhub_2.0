import { createAdminClient, requireAuthenticatedUser } from "../_shared/supabase.ts";
import { getCorsHeaders, HttpError, jsonResponse, safeErrorMessage } from "../_shared/http.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: getCorsHeaders(req) });
  try {
    if (req.method !== "POST") throw new HttpError(405, "Method not allowed");
    const { user, userClient } = await requireAuthenticatedUser(req.headers.get("Authorization"));

    const { error: requestError } = await userClient.rpc("request_own_account_deletion");
    if (requestError) throw new HttpError(400, requestError.message);

    const admin = createAdminClient();
    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id, true);
    if (deleteError) throw new HttpError(502, "Your profile was removed, but sign-in deletion could not be completed. Contact support with this message.");

    const { error: completedError } = await admin
      .from("users")
      .update({ account_deleted_at: new Date().toISOString() })
      .eq("id", user.id);
    if (completedError) throw new HttpError(502, "Your sign-in was removed, but completion could not be recorded. Contact support with this message.");

    return jsonResponse(200, { deleted: true, retainedRecords: "Completed transaction and safety records may be retained where required by law." }, req);
  } catch (error) {
    return jsonResponse(error instanceof HttpError ? error.status : 500,
      { error: safeErrorMessage(error, "Unable to delete your account") }, req);
  }
});
