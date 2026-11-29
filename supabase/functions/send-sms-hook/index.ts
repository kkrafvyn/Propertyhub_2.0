import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";
import { handleSendSmsHook, type HookPayload } from "./handler.ts";

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get("SEND_SMS_HOOK_SECRET")?.replace(
    /^v1,whsec_/,
    "",
  );
  if (!secret) {
    return new Response(
      JSON.stringify({
        error: { http_code: 503, message: "SMS hook is not configured" },
      }),
      { status: 503, headers: { "Content-Type": "application/json" } },
    );
  }
  let webhook: Webhook;
  try {
    webhook = new Webhook(secret);
  } catch {
    return new Response(
      JSON.stringify({
        error: {
          http_code: 503,
          message: "SMS hook configuration needs attention",
        },
      }),
      {
        status: 503,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
  }
  return handleSendSmsHook(req, {
    verify: (raw, headers) => webhook.verify(raw, headers) as HookPayload,
  });
});
