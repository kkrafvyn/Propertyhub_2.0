import { supabase } from "./supabase";
import { isAiAssistantEnabledForApp } from "./app-feature-gates";
import { Database } from "./database.types";
import { clientIntegrations } from "./integrations";
import { AI_ASSISTANT_DISCLAIMER, TRUST_LABELS } from "./legal-disclaimers";

export type AiSource = "openai" | "qwen" | "nvidia" | "gemini" | "local";
export type AiResponseMode = "llm" | "local_faq";
export type AiDocumentTask =
  | "review"
  | "summarize"
  | "extract_fields"
  | "compare"
  | "ocr_transcribe"
  | "maintenance_draft"
  | "listing_draft"
  | "lease_draft"
  | "bank_statement_draft";

export const MAX_DOCUMENT_OCR_PAGES = 50;

type AISearch = Database["public"]["Tables"]["ai_searches"]["Row"];
type AIRecommendation =
  Database["public"]["Tables"]["ai_recommendations"]["Row"];

function parseSearchQueryLocally(query: string) {
  const filters: Record<string, any> = {};
  const lower = query.toLowerCase();

  const priceMatch = query.match(/(?:under|below|less than)\s+(\d+)/i);
  if (priceMatch) filters.priceMax = parseInt(priceMatch[1]);

  const priceRangeMatch = query.match(/(\d+).*to.*(\d+)/i);
  if (priceRangeMatch) {
    filters.priceMin = parseInt(priceRangeMatch[1]);
    filters.priceMax = parseInt(priceRangeMatch[2]);
  }

  const bedroomMatch = query.match(/(\d+)\s*(?:bed|br|bedroom)/i);
  if (bedroomMatch) filters.bedrooms = parseInt(bedroomMatch[1]);

  const bathroomMatch = query.match(/(\d+)\s*(?:bath|bathroom)/i);
  if (bathroomMatch) filters.bathrooms = parseInt(bathroomMatch[1]);

  if (/(rent|rental|monthly)/i.test(query)) filters.listingType = "rental";
  if (/(lease|leasing)/i.test(query)) filters.listingType = "lease";
  if (/(buy|sale|purchase|own)/i.test(query)) filters.listingType = "sale";
  if (/(short stay|airbnb|nightly|weekend stay|vacation)/i.test(query))
    filters.listingType = "short_stay";

  if (/(apartment|flat|condo)/i.test(query)) filters.propertyType = "apartment";
  if (/(house|home|villa|duplex)/i.test(query)) filters.propertyType = "house";
  if (/(office|workspace)/i.test(query)) filters.propertyType = "office";
  if (/(commercial|shop|retail)/i.test(query))
    filters.propertyType = "commercial";
  if (/(land|plot)/i.test(query)) filters.propertyType = "land";

  const locations = [
    "legon",
    "osu",
    "cantonments",
    "accra",
    "kumasi",
    "tema",
    "east legon",
    "airport",
  ];
  for (const loc of locations) {
    if (lower.includes(loc)) filters.location = loc;
  }

  return filters;
}

const FAQ_ENTRIES: Array<{ keywords: string[]; answer: string }> = [
  {
    keywords: ["escrow", "hold", "release", "payment", "funds"],
    answer: `BaytMiftah does not hold, custody, or control customer funds and does not operate an escrow service. ${TRUST_LABELS.payment_hold.disclaimer}`,
  },
  {
    keywords: ["kyc", "verify", "verification", "identity"],
    answer: `KYC helps confirm identity before high-value actions. Upload a government ID in Settings → Verification. ${TRUST_LABELS.id_checked.disclaimer}`,
  },
  {
    keywords: ["rent", "lease", "tenant"],
    answer:
      "For rentals, apply from the listing page, track your application in My BaytMiftah, and sign your lease digitally once approved. Rent schedules and maintenance requests are available in the Leases and Maintenance sections.",
  },
  {
    keywords: ["booking", "short stay", "check-in", "guest"],
    answer:
      "Short-stay bookings can be instant or request-to-book depending on the host. After payment you receive confirmation, check-in instructions, and can message the host from Messages.",
  },
  {
    keywords: ["offer", "purchase", "buy", "negotiate"],
    answer:
      "To buy a property, schedule a viewing, submit an offer from the listing page, and respond to counter-offers in your Applications workflow. Deposits and closing steps are tracked in Documents and Payments.",
  },
  {
    keywords: ["maintenance", "repair", "fix"],
    answer:
      "Tenants can submit maintenance requests with photos from My BaytMiftah → Maintenance. You will see status updates as the property manager assigns a vendor and completes the job.",
  },
  {
    keywords: ["refund", "cancel", "cancellation"],
    answer:
      "Cancellation and refund rules depend on the listing type and host/agency policy. Check your booking or deal case timeline for the applicable policy and contact support if you need help.",
  },
  {
    keywords: ["document", "sign", "lease agreement", "contract"],
    answer:
      "Documents appear in My BaytMiftah → Documents grouped by folder. Pending items that require your signature are highlighted — open the document and use Sign when you are ready.",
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

function listingTypeLabel(listingType?: string) {
  switch (listingType) {
    case "sale":
      return "for sale";
    case "lease":
      return "for lease";
    case "short_stay":
      return "for short stays";
    default:
      return "for rent";
  }
}

export const aiAssistantService = {
  async parseSearchQuery(query: string) {
    if (clientIntegrations.supabase.configured) {
      try {
        const { data, error } = await supabase.functions.invoke(
          "parse-search-query",
          {
            body: { query },
          },
        );

        if (!error && data && typeof data === "object" && "filters" in data) {
          return (data as { filters: Record<string, unknown> }).filters;
        }
      } catch (error) {
        console.warn(
          "AI search edge function unavailable, using local parser:",
          error,
        );
      }
    }

    return parseSearchQueryLocally(query);
  },

  // Log search query
  async logSearch(
    userId: string,
    organizationId: string | null,
    query: string,
    resultsCount?: number,
  ) {
    const filters = await this.parseSearchQuery(query);

    const { data, error } = await supabase
      .from("ai_searches")
      .insert({
        user_id: userId,
        organization_id: organizationId,
        query,
        parsed_filters: filters,
        results_count: resultsCount ?? null,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async getSearchHistory(userId: string, limit = 10) {
    const { data, error } = await supabase
      .from("ai_searches")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  },

  async getSavedSearches(userId: string) {
    const { data, error } = await supabase
      .from("saved_searches")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return data || [];
  },

  async saveSearch(params: {
    userId: string;
    organizationId?: string | null;
    name: string;
    query: string;
    filters: Record<string, any>;
    alerts?: boolean;
  }) {
    const { data, error } = await supabase
      .from("saved_searches")
      .insert({
        user_id: params.userId,
        organization_id: params.organizationId || null,
        name: params.name,
        query: params.query,
        filters: params.filters,
        alerts: params.alerts ?? false,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async deleteSavedSearch(savedSearchId: string) {
    const { error } = await supabase
      .from("saved_searches")
      .delete()
      .eq("id", savedSearchId);

    if (error) throw error;
  },

  async toggleSavedSearchAlert(savedSearchId: string, alerts: boolean) {
    const { data, error } = await supabase
      .from("saved_searches")
      .update({
        alerts,
        updated_at: new Date().toISOString(),
      })
      .eq("id", savedSearchId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  // Get AI recommendations for user
  async getRecommendations(userId: string, limit = 10) {
    const { data, error } = await supabase
      .from("ai_recommendations")
      .select(
        `
        *,
        listing:listings(
          *,
          property:properties(*),
          organization:organizations(name, logo_url, verified)
        )
      `,
      )
      .eq("user_id", userId)
      .order("confidence_score", { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data;
  },

  // Generate recommendations based on user preferences
  async generateRecommendations(userId: string) {
    const { data: prefs } = await supabase
      .from("user_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (!prefs) return [];

    // Find matching listings
    let query = supabase
      .from("listings")
      .select("*")
      .eq("status", "listed")
      .eq("visibility", "public");

    if (prefs.preferred_price_min) {
      query = query.gte("price", prefs.preferred_price_min);
    }
    if (prefs.preferred_price_max) {
      query = query.lte("price", prefs.preferred_price_max);
    }

    const { data: listings, error } = await query.limit(20);
    if (error) throw error;

    // Create recommendations with confidence scores
    const recommendations = (listings || []).map((listing) => ({
      user_id: userId,
      listing_id: listing.id,
      reason: `Matches your preferred criteria`,
      confidence_score: this.calculateMatchConfidence(listing, prefs),
    }));

    const { error: insertError } = await supabase
      .from("ai_recommendations")
      .insert(recommendations);

    if (insertError) throw insertError;
    return recommendations;
  },

  calculateMatchConfidence(
    listing: { price?: number | null },
    preferences: Record<string, any>,
  ) {
    let score = 0.5;

    if (
      preferences.preferred_price_min &&
      preferences.preferred_price_max &&
      listing.price != null &&
      listing.price >= preferences.preferred_price_min &&
      listing.price <= preferences.preferred_price_max
    ) {
      score += 0.35;
    }

    return Math.min(Math.round(score * 100) / 100, 1);
  },

  // Track recommendation click
  async trackRecommendationClick(recommendationId: string) {
    const { error } = await supabase
      .from("ai_recommendations")
      .update({ clicked: true })
      .eq("id", recommendationId);

    if (error) throw error;
  },

  // Update user preferences
  async updatePreferences(userId: string, preferences: Partial<any>) {
    const { data, error } = await supabase
      .from("user_preferences")
      .upsert(
        {
          user_id: userId,
          ...preferences,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      )
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  generateListingDescription(input: {
    address?: string;
    city?: string;
    region?: string;
    category?: string;
    bedrooms?: number | null;
    bathrooms?: number | null;
    squareMeters?: number | null;
    amenities?: string[];
    listingType?: string;
    price?: number | null;
    currency?: string;
  }) {
    const location =
      [input.address, input.city, input.region].filter(Boolean).join(", ") ||
      "Ghana";
    const category = input.category || "property";
    const beds = input.bedrooms ? `${input.bedrooms}-bedroom ` : "";
    const baths = input.bathrooms ? `${input.bathrooms} bathroom` : "";
    const size = input.squareMeters ? `${input.squareMeters} sqm` : "";
    const amenityList = (input.amenities || []).filter(Boolean);
    const priceLine =
      input.price && input.price > 0
        ? `Listed ${listingTypeLabel(input.listingType)} at ${input.currency || "GHS"} ${input.price.toLocaleString()}.`
        : `Available ${listingTypeLabel(input.listingType)}.`;

    const paragraphs = [
      `Discover this ${beds}${category} ${listingTypeLabel(input.listingType)} in ${location}. ${priceLine}`,
      [beds && `${input.bedrooms} bedrooms`, baths, size]
        .filter(Boolean)
        .join(" · ") || "Flexible layout with practical living space.",
      amenityList.length > 0
        ? `Highlights include ${amenityList.slice(0, 6).join(", ")}.`
        : "Well positioned for convenient access to local amenities and transport.",
      "Contact the listing team to arrange a viewing or request more details.",
    ];

    return paragraphs.filter(Boolean).join("\n\n");
  },

  summarizeDocument(title: string, content: string) {
    const normalized = content.replace(/\s+/g, " ").trim();
    if (!normalized) {
      return `No readable content found in "${title}".`;
    }

    const sentences = normalized
      .split(/(?<=[.!?])\s+/)
      .map((sentence) => sentence.trim())
      .filter((sentence) => sentence.length > 24);

    const summaryPoints = (
      sentences.length > 0 ? sentences : [normalized]
    ).slice(0, 4);
    const wordCount = normalized.split(/\s+/).length;

    return [
      `Summary of "${title}" (${wordCount} words):`,
      ...summaryPoints.map((point, index) => `${index + 1}. ${point}`),
      summaryPoints.length >= 4
        ? "Review the full document before signing or making a payment."
        : "Open the full document for complete terms and obligations.",
    ].join("\n");
  },

  answerFaq(question: string, context?: string) {
    const contextual = pickFaqAnswer(question);
    if (contextual) return `${contextual}\n\n${AI_ASSISTANT_DISCLAIMER}`;

    if (context === "documents") {
      return `Open Documents in My BaytMiftah to preview, download, or sign agreements. Ask about a specific document type such as lease, offer, or receipt.\n\n${AI_ASSISTANT_DISCLAIMER}`;
    }

    if (context === "payments") {
      return `Your wallet shows balances, payment holds, and transaction history. ${TRUST_LABELS.payment_hold.disclaimer}\n\n${AI_ASSISTANT_DISCLAIMER}`;
    }

    if (context === "maintenance") {
      return `Describe the issue, add photos if possible, and submit a maintenance request. Urgent issues like water leaks or security problems should be flagged in your message.\n\n${AI_ASSISTANT_DISCLAIMER}`;
    }

    if (context === "property") {
      return `Ask about neighborhood fit, commute, pricing, or next steps for this listing. You can schedule a viewing or message the host/agency directly from the property page.\n\n${AI_ASSISTANT_DISCLAIMER}`;
    }

    if (context === "kyc") {
      return `Use a clear photo of your Ghana Card, passport, or national ID with all corners visible. Match your legal name exactly, avoid glare, and prefer JPG/PNG. Reviews are typically completed within 1–2 business days. ${TRUST_LABELS.id_checked.disclaimer}\n\n${AI_ASSISTANT_DISCLAIMER}`;
    }

    return `BaytMiftah AI can help with search, documents, payments, bookings, and maintenance. Try asking about verification, offers, leases, or refunds.\n\n${AI_ASSISTANT_DISCLAIMER}`;
  },

  /** Ask the AI assistant (OpenAI when configured, local FAQ fallback otherwise). */
  async askAssistant(params: {
    message: string;
    context?: string;
    organizationId?: string;
    history?: Array<{ role: "user" | "assistant"; content: string }>;
    documentTask?: AiDocumentTask;
    documentConsent?: boolean;
    documents?: Array<{
      title: string;
      content: string;
      pageCount?: number;
      images?: Array<{ page: number; dataUrl: string }>;
    }>;
  }): Promise<{
    answer: string;
    source: AiSource;
    responseMode: AiResponseMode;
  }> {
    if (params.documents?.length && !clientIntegrations.supabase.configured) {
      throw new Error("Document AI needs the configured workspace AI service. Your extracted document text was not sent or stored.");
    }

    if (!isAiAssistantEnabledForApp()) {
      return {
        answer: `The AI assistant is turned off for this platform. Contact your administrator.\n\n${AI_ASSISTANT_DISCLAIMER}`,
        source: "local",
        responseMode: "local_faq",
      };
    }

    if (clientIntegrations.supabase.configured) {
      try {
        const { data, error } = await supabase.functions.invoke(
          "ai-assistant",
          {
            body: {
              action: params.documents?.length ? "chat_document" : "chat",
              message: params.message,
              context: params.context,
              organizationId: params.organizationId,
              history: params.history,
              documentTask: params.documentTask ?? "review",
              documentConsent: params.documentConsent,
              documents: params.documents,
            },
          },
        );

        if (!error && data && typeof data === "object" && "answer" in data) {
          const payload = data as {
            answer: string;
            source?: AiSource;
            responseMode?: AiResponseMode;
          };
          const source: AiSource =
            payload.source === "openai" ||
            payload.source === "qwen" ||
            payload.source === "nvidia" ||
            payload.source === "gemini"
              ? payload.source
              : "local";
          const responseMode: AiResponseMode =
            payload.responseMode === "local_faq" ||
            payload.responseMode === "llm"
              ? payload.responseMode
              : source === "local"
                ? "local_faq"
                : "llm";
          return {
            answer: payload.answer,
            source,
            responseMode,
          };
        }
        if (params.documents?.length) {
          throw error || new Error("The document assistant returned an invalid response.");
        }
      } catch (error) {
        if (params.documents?.length) {
          console.error("Document assistant request failed:", error);
          throw new Error("The AI could not process this document. Your local file was not saved; try again when the AI service is available.");
        }
        console.warn(
          "AI assistant edge function unavailable, using local FAQ:",
          error,
        );
      }
    }

    return {
      answer: this.answerFaq(params.message, params.context),
      source: "local",
      responseMode: "local_faq",
    };
  },

  async generateListingDescriptionRemote(
    input: Parameters<typeof this.generateListingDescription>[0],
    organizationId?: string,
  ) {
    if (!isAiAssistantEnabledForApp()) {
      return this.generateListingDescription(input);
    }
    if (
      clientIntegrations.ai.enhanced &&
      clientIntegrations.supabase.configured
    ) {
      try {
        const { data, error } = await supabase.functions.invoke(
          "ai-assistant",
          {
            body: {
              action: "describe_listing",
              listing: input,
              organizationId,
            },
          },
        );
        if (!error && data && typeof data === "object" && "answer" in data) {
          return (data as { answer: string }).answer;
        }
      } catch (error) {
        console.warn(
          "Remote listing description failed, using template:",
          error,
        );
      }
    }

    return this.generateListingDescription(input);
  },
};

export async function transcribeScannedDocumentPages(params: {
  documents: Array<{
    title: string;
    sha256: string;
    images: Array<{ page: number; dataUrl: string }>;
  }>;
  organizationId?: string;
  completedPages: Record<string, string>;
  onPageTranscribed: (key: string, text: string) => void;
  onProgress: (completed: number, total: number) => void;
}) {
  const total = params.documents.reduce((count, document) => count + document.images.length, 0);
  if (total > MAX_DOCUMENT_OCR_PAGES) {
    throw new Error(`OCR is limited to ${MAX_DOCUMENT_OCR_PAGES} scanned pages per request.`);
  }
  const completedPages = { ...params.completedPages };
  let completed = 0;
  for (const document of params.documents) {
    let batch: typeof document.images = [];
    let batchCharacters = 0;
    const transcribeBatch = async () => {
      if (!batch.length) return;
      const requestedPages = new Set(batch.map((image) => image.page));
      const response = await aiAssistantService.askAssistant({
        message: "Transcribe these scanned pages verbatim. Return one text entry for each requested page number.",
        context: "workspace",
        organizationId: params.organizationId,
        documentTask: "ocr_transcribe",
        documentConsent: true,
        documents: [{ title: document.title, content: "", images: batch }],
      });
      let payload: unknown;
      try {
        payload = JSON.parse(response.answer.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
      } catch {
        throw new Error(`OCR returned invalid structured output for ${document.title}. Completed pages have been kept; retry to resume.`);
      }
      const pages = payload && typeof payload === "object" && !Array.isArray(payload)
        ? (payload as Record<string, unknown>).pages
        : undefined;
      if (!Array.isArray(pages)) {
        throw new Error(`OCR returned no page transcripts for ${document.title}. Completed pages have been kept; retry to resume.`);
      }
      const received = new Map<number, string>();
      for (const item of pages) {
        if (!item || typeof item !== "object" || Array.isArray(item)) continue;
        const page = (item as Record<string, unknown>).page;
        const text = (item as Record<string, unknown>).text;
        if (typeof page === "number" && Number.isInteger(page) && requestedPages.has(page) && typeof text === "string") {
          received.set(page, text.slice(0, 100_000));
        }
      }
      if (received.size !== requestedPages.size) {
        throw new Error(`OCR missed one or more pages in ${document.title}. Completed pages have been kept; retry to resume.`);
      }
      for (const [page, text] of received) {
        const key = `${document.sha256}:${page}`;
        completedPages[key] = text;
        params.onPageTranscribed(key, text);
        completed += 1;
        params.onProgress(completed, total);
      }
      batch = [];
      batchCharacters = 0;
    };

    for (const image of document.images) {
      const key = `${document.sha256}:${image.page}`;
      if (params.completedPages[key] !== undefined) {
        completed += 1;
        params.onProgress(completed, total);
        continue;
      }
      const imageCharacters = image.dataUrl.length;
      if (imageCharacters > 1_500_000) {
        throw new Error(`Scanned page ${image.page} in ${document.title} exceeds the 1.5 MB image limit.`);
      }
      if (batch.length >= 5 || batchCharacters + imageCharacters > 1_500_000) {
        await transcribeBatch();
      }
      batch.push(image);
      batchCharacters += imageCharacters;
    }
    await transcribeBatch();
  }

  return params.documents.map((document) => {
    const text = document.images
      .map((image) => {
        const pageText = completedPages[`${document.sha256}:${image.page}`];
        return pageText === undefined
          ? null
          : `[Page ${image.page}]\n${pageText}`;
      })
      .filter((page): page is string => page !== null)
      .join("\n\n");
    return { sha256: document.sha256, text };
  });
}
