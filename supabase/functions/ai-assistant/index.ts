import { getCorsHeaders, HttpError, jsonResponse } from "../_shared/http.ts";
import { enforceRateLimit, rateLimitKey } from "../_shared/rate-limit.ts";
import { requireOrgAiAccess } from "../_shared/org-auth.ts";
import { reserveAiAction } from "../_shared/ai-budget.ts";
import {
  createAdminClient,
  requireAuthenticatedUser,
} from "../_shared/supabase.ts";
import {
  type AiSource,
  type AiProvider,
  chatCompletion,
  isLlmConfigured,
  resolveAiProvider,
  smartModeHint,
} from "../_shared/llm-provider.ts";
import {
  isPlatformFeatureEnabled,
  PLATFORM_FEATURE_KEYS,
} from "../_shared/platform-feature-flags.ts";

type AssistantAction = "chat" | "describe_listing" | "summarize_document";

const WORKSPACE_CONTEXTS = new Set(["workspace", "listing", "document"]);

const FAQ_ENTRIES: Array<{ keywords: string[]; answer: string }> = [
  {
    keywords: ["escrow", "hold", "release"],
    answer:
      "Escrow holds your payment securely until agreed milestones are met. Funds stay in your BaytMiftah wallet escrow balance and are released when both sides confirm the step.",
  },
  {
    keywords: ["kyc", "verify", "verification", "identity"],
    answer:
      "KYC verification confirms your identity before high-value actions. Upload a government ID in Settings → Verification.",
  },
  {
    keywords: ["rent", "lease", "tenant"],
    answer:
      "For rentals, apply from the listing page and track your application in My BaytMiftah. Leases, payments, and maintenance live under Leases and Maintenance.",
  },
  {
    keywords: ["booking", "short stay", "check-in", "guest"],
    answer:
      "Short-stay bookings can be instant or request-to-book. After payment you receive confirmation and can message the host from Messages.",
  },
  {
    keywords: ["offer", "purchase", "buy"],
    answer:
      "To buy, schedule a viewing, submit an offer from the listing page, and track deposits in Applications and Payments.",
  },
];

function pickFaqAnswer(question: string) {
  const lower = question.toLowerCase();
  for (const entry of FAQ_ENTRIES) {
    if (entry.keywords.some((keyword) => lower.includes(keyword))) {
      return entry.answer;
    }
  }
  return null;
}

function localChatAnswer(message: string, context?: string) {
  const faq = pickFaqAnswer(message);
  if (faq) return faq;

  if (context === "workspace") {
    return "BaytMiftah AI can help draft listing copy, summarize leads, and suggest follow-ups. Try asking about a neighborhood, pricing angle, or next steps for a lead.";
  }

  if (context === "property") {
    return "Ask about neighborhood fit, commute, pricing, or next steps for this listing. You can schedule a viewing or message the host from the property page.";
  }

  if (context === "kyc") {
    return "For KYC, use a clear photo of your Ghana Card, passport, or national ID. Ensure all corners are visible, avoid glare, and match the legal name on your ID. Upload JPG or PNG when possible — PDFs are reviewed manually.";
  }

  return `BaytMiftah AI can help with search, documents, payments, escrow, bookings, and maintenance. ${smartModeHint()}`;
}

async function chatWithLlm(
  message: string,
  context?: string,
  history?: Array<{ role: string; content: string }>,
  onProvider?: (provider: AiProvider) => void,
) {
  const systemPrompt =
    context === "workspace"
      ? "You are BaytMiftah AI, a real estate operations copilot for agencies and landlords in Ghana and West Africa. Be concise, practical, and action-oriented."
      : context === "kyc"
        ? "You are BaytMiftah AI helping users complete identity verification (KYC) on a Ghana property marketplace. Explain document requirements, photo tips, Ghana Card vs passport, privacy, and review timelines. Never promise automatic approval or legal verification. Be concise and reassuring."
        : "You are BaytMiftah AI, a helpful real estate assistant for property search, rentals, leases, short stays, and purchases in Ghana and West Africa. Be concise and trustworthy.";

  return chatCompletion({
    onProvider,
    messages: [
      { role: "system", content: systemPrompt },
      ...(Array.isArray(history) ? history.slice(-6) : []),
      { role: "user", content: message },
    ],
    temperature: 0.4,
  });
}

function requiresWorkspaceOrgScope(context?: string, action?: AssistantAction) {
  return context === "workspace" || action === "describe_listing";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: getCorsHeaders(req) });
  }

  if (req.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" }, req);
  }

  try {
    const authHeader = req.headers.get("Authorization");
    const { user, userClient } = await requireAuthenticatedUser(authHeader);
    await enforceRateLimit({
      bucket: rateLimitKey("ai-assistant", user.id),
      maxHits: 20,
      windowSeconds: 60,
    });

    const admin = createAdminClient();
    if (
      !(await isPlatformFeatureEnabled(
        admin,
        PLATFORM_FEATURE_KEYS.aiAssistant,
      ))
    ) {
      throw new HttpError(503, "AI assistant is disabled platform-wide.");
    }

    const body = await req.json().catch(() => null);
    const action = (body?.action as AssistantAction) || "chat";
    const message =
      typeof body?.message === "string"
        ? body.message.trim().slice(0, 4000)
        : "";
    const context =
      typeof body?.context === "string" ? body.context : undefined;
    const history = Array.isArray(body?.history) ? body.history : [];
    const organizationId =
      typeof body?.organizationId === "string"
        ? body.organizationId.trim()
        : "";
    const activeProvider = resolveAiProvider();

    if (!message && action === "chat") {
      throw new HttpError(400, "message is required");
    }

    if (requiresWorkspaceOrgScope(context, action)) {
      if (!organizationId) {
        throw new HttpError(
          400,
          "organizationId is required for workspace AI actions",
        );
      }

      const admin = createAdminClient();
      await requireOrgAiAccess(admin, user.id, organizationId, action);
    } else if (action === "summarize_document") {
      if (!organizationId) {
        throw new HttpError(
          400,
          "organizationId is required to summarize workspace documents",
        );
      }

      const admin = createAdminClient();
      await requireOrgAiAccess(admin, user.id, organizationId, action);
    } else if (organizationId && WORKSPACE_CONTEXTS.has(context || "")) {
      const admin = createAdminClient();
      await requireOrgAiAccess(admin, user.id, organizationId, action);
    }

    if (organizationId) {
      await requireOrgAiAccess(
        createAdminClient(),
        user.id,
        organizationId,
        action,
      );
      await reserveAiAction(userClient, organizationId, "Assistant", action);
    }
    let answeredBy = activeProvider;
    const onProvider = (provider: AiProvider) => {
      answeredBy = provider;
    };
    let answer: string | null = null;
    let source: AiSource = "local";

    if (action === "chat") {
      try {
        answer = await chatWithLlm(message, context, history, onProvider);
        if (answer && answeredBy) source = answeredBy;
      } catch (error) {
        console.warn("LLM chat failed, using local fallback:", error);
      }

      if (!answer) {
        answer = localChatAnswer(message, context);
      }
    } else if (action === "describe_listing") {
      const input = body?.listing;
      const location =
        [input?.address, input?.city, input?.region]
          .filter(Boolean)
          .join(", ") || "Ghana";
      const prompt = `Write a compelling 2-paragraph property listing description for a ${input?.category || "property"} in ${location}. Bedrooms: ${input?.bedrooms ?? "N/A"}. Price: ${input?.currency || "GHS"} ${input?.price ?? "on request"}.`;

      try {
        answer = await chatWithLlm(prompt, "workspace", undefined, onProvider);
        if (answer && answeredBy) source = answeredBy;
      } catch (error) {
        console.warn("LLM listing description failed:", error);
      }

      if (!answer) {
        answer = `Discover this ${input?.category || "property"} in ${location}. Contact the listing team to arrange a viewing.`;
      }
    } else if (action === "summarize_document") {
      const title = typeof body?.title === "string" ? body.title : "Document";
      const content = typeof body?.content === "string" ? body.content : "";

      try {
        answer = await chatWithLlm(
          `Summarize this document in 3 bullet points:\n\nTitle: ${title}\n\n${content.slice(0, 4000)}`,
          context,
          undefined,
          onProvider,
        );
        if (answer && answeredBy) source = answeredBy;
      } catch (error) {
        console.warn("LLM summarize failed:", error);
      }

      if (!answer) {
        answer = content
          ? `Summary of "${title}": ${content.replace(/\s+/g, " ").trim().slice(0, 280)}...`
          : `No readable content found in "${title}".`;
      }
    } else {
      throw new HttpError(400, "Unsupported action");
    }

    const responseMode = source === "local" ? "local_faq" : "llm";

    return jsonResponse(
      200,
      {
        answer,
        source,
        responseMode,
        provider: source === "local" ? null : source,
      },
      req,
    );
  } catch (error) {
    if (error instanceof HttpError) {
      return jsonResponse(error.status, { error: error.message }, req);
    }

    console.error("ai-assistant error:", error);
    return jsonResponse(500, { error: "Unable to process AI request" }, req);
  }
});
