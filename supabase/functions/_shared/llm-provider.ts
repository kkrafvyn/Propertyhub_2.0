import { HttpError } from "./http.ts";

export type AiProvider = "openai" | "qwen" | "nvidia" | "gemini";
export type AiSource = AiProvider | "local";
type ChatMessage = { role: string; content: string };
type VisionContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };
type VisionMessage = { role: string; content: string | VisionContentPart[] };
type CompletionOptions = {
  temperature?: number;
  responseFormat?: "text" | "json_object";
  onProvider?: (provider: AiProvider) => void;
};
type ChatCompletionOptions = CompletionOptions & { messages: ChatMessage[] };
type VisionCompletionOptions = CompletionOptions & {
  messages: VisionMessage[];
};
const PROVIDER_CONFIG: Record<
  AiProvider,
  {
    defaultModel: string;
    defaultBaseUrl: string;
    apiKeyEnv: string;
    modelEnv: string;
    baseUrlEnv: string;
  }
> = {
  openai: {
    defaultModel: "gpt-4o-mini",
    defaultBaseUrl: "https://api.openai.com/v1",
    apiKeyEnv: "OPENAI_API_KEY",
    modelEnv: "OPENAI_MODEL",
    baseUrlEnv: "OPENAI_BASE_URL",
  },
  qwen: {
    defaultModel: "qwen-plus",
    defaultBaseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    apiKeyEnv: "QWEN_API_KEY",
    modelEnv: "QWEN_MODEL",
    baseUrlEnv: "QWEN_BASE_URL",
  },
  nvidia: {
    defaultModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
    defaultBaseUrl: "https://integrate.api.nvidia.com/v1",
    apiKeyEnv: "NVIDIA_API_KEY",
    modelEnv: "NVIDIA_MODEL",
    baseUrlEnv: "NVIDIA_BASE_URL",
  },
  gemini: {
    defaultModel: "gemini-flash-lite-latest",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    apiKeyEnv: "GEMINI_API_KEY",
    modelEnv: "GEMINI_MODEL",
    baseUrlEnv: "GEMINI_BASE_URL",
  },
};
function normalizeProvider(value: string | undefined): AiProvider | null {
  const name = value?.trim().toLowerCase();
  return name && Object.hasOwn(PROVIDER_CONFIG, name)
    ? (name as AiProvider)
    : null;
}
function configured(provider: AiProvider) {
  return Boolean(Deno.env.get(PROVIDER_CONFIG[provider].apiKeyEnv)?.trim());
}
/** Existing installations retain their provider; fallback is explicitly configured. */
export function resolveAiProvider(): AiProvider | null {
  const explicit = normalizeProvider(Deno.env.get("AI_PROVIDER"));
  if (explicit) {
    if (configured(explicit)) return explicit;
    const fallback = normalizeProvider(Deno.env.get("AI_FALLBACK_PROVIDER"));
    return fallback && configured(fallback) ? fallback : null;
  }
  return (
    (["openai", "qwen", "nvidia", "gemini"] as AiProvider[]).find(configured) ||
    null
  );
}
export function isLlmConfigured(provider = resolveAiProvider()): boolean {
  return provider !== null;
}
function getProviderConfig(provider: AiProvider) {
  const config = PROVIDER_CONFIG[provider];
  const apiKey = Deno.env.get(config.apiKeyEnv)?.trim();
  if (!apiKey) return null;
  return {
    provider,
    apiKey,
    model: Deno.env.get(config.modelEnv)?.trim() || config.defaultModel,
    baseUrl: (
      Deno.env.get(config.baseUrlEnv)?.trim() || config.defaultBaseUrl
    ).replace(/\/$/, ""),
  };
}
function visionModel(provider: AiProvider, textModel: string): string | null {
  if (provider === "nvidia")
    return Deno.env.get("NVIDIA_VISION_MODEL")?.trim() || null;
  if (provider === "gemini")
    return Deno.env.get("GEMINI_VISION_MODEL")?.trim() || textModel;
  if (provider === "qwen")
    return Deno.env.get("QWEN_VISION_MODEL")?.trim() || "qwen-vl-plus";
  return textModel.includes("gpt-4o")
    ? textModel
    : Deno.env.get("OPENAI_VISION_MODEL")?.trim() || "gpt-4o-mini";
}
async function complete(
  options: ChatCompletionOptions | VisionCompletionOptions,
  vision: boolean,
): Promise<string | null> {
  const primary = resolveAiProvider();
  if (!primary) return null;
  const fallback = normalizeProvider(Deno.env.get("AI_FALLBACK_PROVIDER"));
  const providers = [
    primary,
    ...(fallback && fallback !== primary && configured(fallback)
      ? [fallback]
      : []),
  ];
  let lastError: unknown;
  for (const provider of providers) {
    const config = getProviderConfig(provider);
    if (!config) continue;
    const model = vision ? visionModel(provider, config.model) : config.model;
    // Never send uploaded images to a text-only model.
    if (!model) continue;
    try {
      const body: Record<string, unknown> = {
        model,
        messages: options.messages,
        temperature: options.temperature ?? (vision ? 0.2 : 0.4),
      };
      if (provider === "nvidia" || provider === "gemini")
        body.max_tokens = 2048;
      if (provider === "nvidia")
        body.chat_template_kwargs = { enable_thinking: false };
      if (options.responseFormat === "json_object")
        body.response_format = { type: "json_object" };
      let url = `${config.baseUrl}/chat/completions`;
      let headers: Record<string, string> = {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      };
      let requestBody = body;
      if (provider === "gemini") {
        url = `${config.baseUrl}/models/${encodeURIComponent(model.replace(/^models\//, ""))}:generateContent`;
        headers = {
          "x-goog-api-key": config.apiKey,
          "Content-Type": "application/json",
        };
        const system = options.messages
          .filter((message) => message.role === "system")
          .map((message) =>
            typeof message.content === "string" ? message.content : "",
          )
          .join("\n\n");
        const contents = options.messages
          .filter((message) => message.role !== "system")
          .map((message) => ({
            role: message.role === "assistant" ? "model" : "user",
            parts:
              typeof message.content === "string"
                ? [{ text: message.content }]
                : message.content.map((part) => {
                    if (part.type === "text") return { text: part.text };
                    const image = part.image_url.url.match(
                      /^data:([^;]+);base64,([\s\S]+)$/,
                    );
                    if (!image)
                      throw new HttpError(
                        400,
                        "Gemini image analysis requires inline image data",
                      );
                    return {
                      inlineData: { mimeType: image[1], data: image[2] },
                    };
                  }),
          }));
        requestBody = {
          contents,
          ...(system
            ? { systemInstruction: { parts: [{ text: system }] } }
            : {}),
          generationConfig: {
            temperature: options.temperature ?? (vision ? 0.2 : 0.4),
            maxOutputTokens: 2048,
            ...(options.responseFormat === "json_object"
              ? { responseMimeType: "application/json" }
              : {}),
          },
        };
      }
      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(25000),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new HttpError(
          502,
          `${provider} request failed (${response.status})`,
        );
      }
      const payload = await response.json();
      const candidate = payload?.candidates?.[0];
      if (
        provider === "gemini" &&
        (payload?.promptFeedback?.blockReason ||
          ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII"].includes(
            candidate?.finishReason,
          ))
      )
        return null;
      const choice = payload?.choices?.[0];
      // Preserve a provider's content filtering rather than retrying elsewhere.
      if (choice?.finish_reason === "content_filter") return null;
      const content =
        provider === "gemini"
          ? candidate?.content?.parts
              ?.filter(
                (part: { text?: string; thought?: boolean }) =>
                  !part.thought && typeof part.text === "string",
              )
              .map((part: { text: string }) => part.text)
              .join("")
          : choice?.message?.content;
      if (typeof content === "string" && content.trim()) {
        options.onProvider?.(provider);
        return content.trim();
      }
      throw new HttpError(502, `${provider} returned no answer`);
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) throw lastError;
  return null;
}
export function chatCompletion(
  options: ChatCompletionOptions,
): Promise<string | null> {
  return complete(options, false);
}
export function visionChatCompletion(
  options: VisionCompletionOptions,
): Promise<string | null> {
  return complete(options, true);
}
export function smartModeHint(): string {
  return "Live AI is unavailable right now; built-in guidance is still available.";
}
