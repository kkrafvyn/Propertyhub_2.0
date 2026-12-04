import { getCorsHeaders, jsonResponse } from "./http.ts";

export function serveDisabledKycProvider() {
  Deno.serve((req) => {
    if (req.method === "OPTIONS") {
      return new Response(null, { headers: getCorsHeaders(req) });
    }
    return jsonResponse(
      410,
      { error: "External KYC providers are disabled. Use in-house KYC review." },
      req,
    );
  });
}
