import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Brain, Send, MessageSquare, Sparkles, TrendingUp, Paperclip, X, Download, Copy } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/app/components/ui/Card";
import { Button } from "@/app/components/ui/Button";
import { Input } from "@/app/components/ui/Input";
import { Badge } from "@/app/components/ui/badge";
import { useAuth } from "@/app/context/AuthContext";
import {
  aiAssistantService,
  MAX_DOCUMENT_OCR_PAGES,
  transcribeScannedDocumentPages,
  type AiDocumentTask,
} from "@/lib/ai-assistant.service";
import { recommendationEngineService } from "@/lib/recommendation-engine.service";
import { listingService } from "@/lib/listing.service";
import { documentCenterService } from "@/lib/document-center.service";
import {
  documentAiDraftToMarkdown,
  parseDocumentAiComparison,
  parseDocumentAiDraft,
  type DocumentAiDraft,
} from "@/lib/document-ai-result";
import { OperationalQueryState, WorkspacePageShell } from "@/app/components/ux";
import {
  extractLeaseDocument,
  LEASE_DOCUMENT_ACCEPT,
  LEASE_DOCUMENT_LIMITS,
  type ExtractedLeaseDocument,
} from "@/lib/lease-document-extraction";

export function AIAssistant({ organizationId }: { organizationId?: string }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingRecommendations, setLoadingRecommendations] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [workflowOutput, setWorkflowOutput] = useState("");
  const [agencyInsights, setAgencyInsights] = useState<any[]>([]);
  const [attachedDocuments, setAttachedDocuments] = useState<ExtractedLeaseDocument[]>([]);
  const [documentTask, setDocumentTask] = useState<AiDocumentTask>("review");
  const [documentConsent, setDocumentConsent] = useState(false);
  const [documentDraft, setDocumentDraft] = useState("");
  const [documentDraftTitle, setDocumentDraftTitle] = useState("");
  const [extractingDocument, setExtractingDocument] = useState(false);
  const [ocrTranscripts, setOcrTranscripts] = useState<Record<string, string>>({});
  const [ocrProgress, setOcrProgress] = useState({ completed: 0, total: 0, running: false });
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!organizationId) {
      setAgencyInsights([]);
      return;
    }

    let cancelled = false;

    void recommendationEngineService
      .getAgentRecommendations(organizationId)
      .then((insights) => {
        if (!cancelled) setAgencyInsights(insights || []);
      })
      .catch((error) => {
        console.error("Failed to load agency insights:", error);
        if (!cancelled) setAgencyInsights([]);
      });

    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  useEffect(() => {
    if (!user) {
      setLoadingRecommendations(false);
      return;
    }

    let cancelled = false;

    const loadRecommendations = async () => {
      try {
        if (!cancelled) {
          setLoadingRecommendations(true);
          setLoadError(null);
        }
        let data = await aiAssistantService.getRecommendations(user.id, 5);
        if (!data || data.length === 0) {
          await aiAssistantService.generateRecommendations(user.id).catch(() => []);
          data = await aiAssistantService.getRecommendations(user.id, 5);
        }
        if (!cancelled) {
          setRecommendations(data || []);
        }
      } catch (error) {
        console.error("Failed to load recommendations:", error);
        if (!cancelled) {
          setRecommendations([]);
          setLoadError("Unable to load assistant recommendations.");
        }
      } finally {
        if (!cancelled) {
          setLoadingRecommendations(false);
        }
      }
    };

    loadRecommendations();

    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleDocumentSelection = async (files: FileList | null) => {
    if (!files?.length) return;
    const selectedFiles = Array.from(files);
    if (attachedDocuments.length + selectedFiles.length > 3) {
      toast.error("Attach up to three documents at a time.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setExtractingDocument(true);

    try {
      const extracted = await Promise.all(selectedFiles.map((file) => extractLeaseDocument(file)));
      const nextDocuments = [...attachedDocuments, ...extracted];
      const totalCharacters = nextDocuments.reduce((total, document) => total + document.extractedText.length, 0);
      const totalOcrPages = nextDocuments.reduce((total, document) => total + (document.ocrImages?.length || 0), 0);
      const totalOcrImageCharacters = nextDocuments.reduce(
        (total, document) => total + (document.ocrImages || []).reduce((imageTotal, image) => imageTotal + image.dataUrl.length, 0),
        0,
      );
      if (totalCharacters > 100_000) {
        throw new Error("The selected documents exceed the 100,000-character AI limit. Remove a document or choose smaller files.");
      }
      if (totalOcrPages > MAX_DOCUMENT_OCR_PAGES || totalOcrImageCharacters > 15_000_000) {
        throw new Error(`Scanned-document OCR is limited to ${MAX_DOCUMENT_OCR_PAGES} pages and 15 MB of prepared page images per upload.`);
      }
      setAttachedDocuments(nextDocuments);
      setDocumentConsent(false);
      setOcrTranscripts({});
      toast.success(`Attached ${extracted.length} document${extracted.length === 1 ? "" : "s"}.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "The document could not be read.";
      toast.error(message);
    } finally {
      setExtractingDocument(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSearch = async () => {
    if (!user || (!searchQuery.trim() && !attachedDocuments.length) || extractingDocument) return;

    setLoading(true);

    try {
      if (attachedDocuments.length) {
        if (!documentConsent) {
          toast.error("Confirm before sending extracted document text to the AI provider.");
          return;
        }
        if (documentTask === "compare" && attachedDocuments.length < 2) {
          toast.error("Attach at least two documents to compare them.");
          return;
        }
        if (documentTask !== "compare" && attachedDocuments.length > 1) {
          toast.error("Choose Compare documents to process multiple files.");
          return;
        }
        const instruction = searchQuery.trim() || "Complete the requested document task. Do not invent missing information.";
        const filenames = attachedDocuments.map((document) => document.source.fileName).join(", ");
        setDocumentDraftTitle(
          attachedDocuments.length === 1
            ? `${attachedDocuments[0].title} - AI draft`
            : "Compared document draft",
        );
        setChatHistory((current) => [
          ...current,
          {
            role: "user",
            content: `📎 ${filenames}\n${instruction}`,
          },
        ]);

        const ocrDocuments = attachedDocuments
          .filter((document) => document.ocrImages?.length)
          .map((document) => ({
            title: document.title,
            sha256: document.source.sha256,
            images: document.ocrImages || [],
          }));
        let recognizedText = new Map<string, string>();
        if (ocrDocuments.length) {
          const totalOcrPages = ocrDocuments.reduce((total, document) => total + document.images.length, 0);
          setOcrProgress({ completed: 0, total: totalOcrPages, running: true });
          const transcripts = await transcribeScannedDocumentPages({
            documents: ocrDocuments,
            organizationId,
            completedPages: ocrTranscripts,
            onPageTranscribed: (key, text) => setOcrTranscripts((current) => ({ ...current, [key]: text })),
            onProgress: (completed, total) => setOcrProgress({ completed, total, running: true }),
          });
          recognizedText = new Map(transcripts.map((document) => [document.sha256, document.text]));
        }
        const documentsForTask = attachedDocuments.map((document) => ({
          title: document.title,
          content: [
            document.extractedText,
            recognizedText.get(document.source.sha256) || "",
          ].filter(Boolean).join("\n\n"),
          pageCount: document.source.pageCount,
        }));
        if (documentsForTask.some((document) => document.content.length > 100_000)) {
          throw new Error("The OCR output exceeds the 100,000-character AI limit. Remove pages or use a smaller document.");
        }
        const assistant = await aiAssistantService.askAssistant({
          message: instruction,
          context: "workspace",
          organizationId,
          documentTask,
          documentConsent,
          history: chatHistory.map((message) => ({ role: message.role, content: message.content })),
          documents: documentsForTask,
        });

        setChatHistory((current) => [
          ...current,
          { role: "assistant", content: assistant.answer },
        ]);
        if (["extract_fields", "maintenance_draft", "listing_draft", "lease_draft", "bank_statement_draft", "compare"].includes(documentTask)) {
          try {
            const jsonText = assistant.answer.trim()
              .replace(/^```(?:json)?\s*/i, "")
              .replace(/\s*```$/, "");
            const parsedDraft = parseDocumentAiDraft(jsonText);
            const parsedComparison = parseDocumentAiComparison(jsonText);
            setDocumentDraft(JSON.stringify(parsedDraft || parsedComparison || JSON.parse(jsonText), null, 2));
          } catch {
            setDocumentDraft(assistant.answer);
          }
        } else {
          setDocumentDraft("");
        }
        setSearchQuery("");
        setAttachedDocuments([]);
        setDocumentConsent(false);
        setOcrTranscripts({});
        setOcrProgress({ completed: 0, total: 0, running: false });
        return;
      }

      const query = searchQuery.trim();
      const filters = await aiAssistantService.parseSearchQuery(query);
      const searchResults = await listingService.searchListings(filters, 8, 0);

      await aiAssistantService.logSearch(user.id, null, query, searchResults.length);

      setResults(searchResults);
      setChatHistory((current) => [
        ...current,
        { role: "user", content: query },
        {
          role: "assistant",
          content:
            searchResults.length > 0
              ? `I found ${searchResults.length} matching properties. Open any result to keep the conversation moving.`
              : "I didn't find a matching property yet. Try broadening the location or budget.",
        },
      ]);
      setSearchQuery("");
    } catch (error) {
      console.error("Failed to process assistant request:", error);
      toast.error(error instanceof Error ? error.message : "The assistant couldn't process that request.");
    } finally {
      setLoading(false);
      setOcrProgress((current) => ({ ...current, running: false }));
    }
  };

  const handleRecommendationClick = async (recommendation: any) => {
    try {
      await aiAssistantService.trackRecommendationClick(recommendation.id);
    } catch (error) {
      console.error("Failed to track recommendation click:", error);
    }

    if (recommendation.listing_id) {
      navigate(`/property/${recommendation.listing_id}`);
    }
  };

  const saveWorkspaceDraft = async () => {
    if (!organizationId || !user || !documentDraft.trim()) {
      toast.error("A workspace and signed-in user are required to save this draft.");
      return;
    }

    try {
      let content = documentDraft.trim();
      try {
        const draft = JSON.parse(content);
        const evidenceDraft = parseDocumentAiDraft(content);
        if (evidenceDraft) content = documentAiDraftToMarkdown(evidenceDraft);
        else if (typeof draft?.draft_text === "string" && draft.draft_text.trim()) content = draft.draft_text.trim();
      } catch {
        // Plain-text assistant drafts can be saved as-is after user review.
      }

      await documentCenterService.createDocument({
        organizationId,
        createdBy: user.id,
        title: documentDraftTitle || "AI-assisted document draft",
        documentType: documentTask === "lease_draft" ? "agreement" : "other",
        contentMarkdown: content,
        publicVisibility: false,
        signatureRequired: false,
        publicSummary: "AI-assisted draft. Review all terms and missing fields before use.",
      });
      toast.success("Reviewed draft saved to workspace Documents as a draft.");
    } catch (error) {
      console.error("Failed to save AI lease draft:", error);
      toast.error("Could not save this draft to workspace Documents.");
    }
  };

  const updateDocumentDraft = (update: (draft: DocumentAiDraft) => void) => {
    const parsedDraft = parseDocumentAiDraft(documentDraft);
    if (!parsedDraft) return;
    update(parsedDraft);
    setDocumentDraft(JSON.stringify({
      fields: parsedDraft.fields.map(({ conflict: _conflict, ...field }) => field),
      missing_fields: parsedDraft.missingFields,
      draft_text: parsedDraft.draftText,
    }, null, 2));
  };

  const copyDocumentDraft = async () => {
    try {
      await navigator.clipboard.writeText(documentDraft);
      toast.success("Draft copied.");
    } catch (error) {
      console.error("Could not copy AI draft:", error);
      toast.error("Clipboard access is unavailable.");
    }
  };

  const handleWorkflowAction = (action: "follow_up" | "summary" | "pricing") => {
    const latestUserPrompt = [...chatHistory].reverse().find((item) => item.role === "user")?.content;
    const topResult = results[0];
    const topRecommendation = recommendations[0];

    if (action === "follow_up") {
      setWorkflowOutput(
        topResult
          ? `Draft follow-up:\n\nHi ${
              user?.user_metadata?.full_name || "team"
            },\nThanks for the interest in ${topResult.property?.address || "the property"}. The next best step is to confirm viewing availability and clarify budget expectations before sending payment instructions.\n\nSuggested CTA: Would you like us to lock a viewing slot this week?`
          : "Run a search first so the assistant can draft a follow-up tied to a real property."
      );
      return;
    }

    if (action === "summary") {
      setWorkflowOutput(
        latestUserPrompt
          ? `Lead intent summary:\n\nThe latest request was "${latestUserPrompt}". The buyer/renter is likely optimizing for ${
              results[0]?.listing_type || "property type"
            }, location, and budget fit. Recommended next action: confirm must-haves, offer 2-3 shortlisted listings, and move quickly to a viewing request.`
          : "Start a search or recommendation flow first so the assistant has context to summarize."
      );
      return;
    }

    setWorkflowOutput(
      topRecommendation
        ? `Pricing angle:\n\n${
            topRecommendation.listing?.property?.address || "This recommended listing"
          } appears to fit current user behavior strongly. Consider emphasizing the value story around ${
            topRecommendation.listing?.property?.city || "the location"
          } and timing urgency if inventory is limited.`
        : "Recommendations will power pricing and positioning guidance once the assistant has enough user behavior."
    );
  };

  const queryPhase = loadError ? "error" : loadingRecommendations ? "loading" : "ready";
  const parsedDocumentDraft = documentDraft ? parseDocumentAiDraft(documentDraft) : null;
  const parsedDocumentComparison = documentDraft ? parseDocumentAiComparison(documentDraft) : null;

  return (
    <WorkspacePageShell
      title="AI Property Assistant"
      description={`Search listings, analyze documents, compare versions, extract fields, and prepare reviewable drafts. Scanned PDFs use consented provider OCR on up to ${MAX_DOCUMENT_OCR_PAGES} pages.`}
    >
      <OperationalQueryState
        phase={queryPhase}
        errorMessage={loadError || undefined}
        onRetry={() => {
          if (user) {
            setLoadError(null);
            setLoadingRecommendations(true);
            void aiAssistantService.getRecommendations(user.id, 5).then(setRecommendations).catch(() => setLoadError("Unable to load assistant recommendations.")).finally(() => setLoadingRecommendations(false));
          }
        }}
      >
    <div className="space-y-6">
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <Card className="p-4 h-96 flex flex-col">
            <div className="flex-1 overflow-y-auto space-y-4 mb-4">
              {chatHistory.length === 0 ? (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  <div className="text-center">
                    <MessageSquare className="w-12 h-12 mx-auto mb-2 opacity-50" />
                    <p>Try a prompt like "3 bedroom rental in East Legon under 8000"</p>
                  </div>
                </div>
              ) : (
                chatHistory.map((message, index) => (
                  <div
                    key={`${message.role}-${index}`}
                    className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-md px-3 py-2 rounded-lg ${
                        message.role === "user"
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary"
                      }`}
                    >
                      <p className="text-sm">{message.content}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {attachedDocuments.length > 0 && (
              <div className="mb-2 space-y-2 rounded-lg border bg-secondary/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold">Documents attached ({attachedDocuments.length}/3)</p>
                  <button
                    type="button"
                    className="text-xs text-muted-foreground underline"
                    onClick={() => {
                      setAttachedDocuments([]);
                      setDocumentConsent(false);
                      setOcrTranscripts({});
                      setOcrProgress({ completed: 0, total: 0, running: false });
                    }}
                  >
                    Remove all
                  </button>
                </div>
                {attachedDocuments.map((document, index) => (
                  <div key={`${document.source.sha256}-${index}`} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate">
                      📎 {document.source.fileName}
                      {document.ocrImages?.length
                        ? ` · OCR pages ${document.ocrImages.map((image) => image.page).join(", ")} of ${document.source.pageCount}`
                        : ""}
                    </span>
                    <button
                      type="button"
                      className="shrink-0 rounded p-1 text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setAttachedDocuments((current) => current.filter((_, itemIndex) => itemIndex !== index));
                        setDocumentConsent(false);
                        setOcrTranscripts({});
                        setOcrProgress({ completed: 0, total: 0, running: false });
                      }}
                      aria-label={`Remove ${document.source.fileName}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {ocrProgress.total > 0 && (
                  <p className="text-xs text-muted-foreground" aria-live="polite">
                    {ocrProgress.running
                      ? `Reading scanned pages ${ocrProgress.completed}/${ocrProgress.total}. Completed pages stay available if you need to retry.`
                      : `Scanned pages ready for OCR: ${ocrProgress.total}.`}
                  </p>
                )}
                {attachedDocuments.some((document) => document.omittedOcrPages) && (
                  <p className="text-xs text-amber-700">
                    Some scanned pages could not be prepared. Omitted pages are not included in the analysis.
                  </p>
                )}
                <label className="flex cursor-pointer items-start gap-2 border-t pt-2 text-[11px] leading-relaxed text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={documentConsent}
                    onChange={(event) => setDocumentConsent(event.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I agree to send extracted text and any scanned-page images to the configured AI provider for this request. Provider data-handling terms apply; the app does not retain these attachments.
                  </span>
                </label>
              </div>
            )}

            <div className="flex gap-2 pt-4 border-t">
              <input
                ref={fileInputRef}
                type="file"
                accept={LEASE_DOCUMENT_ACCEPT}
                multiple
                className="hidden"
                onChange={(event) => void handleDocumentSelection(event.target.files)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                disabled={loading || extractingDocument}
                onClick={() => fileInputRef.current?.click()}
                title={`Attach PDF, DOCX, TXT, or Markdown · up to ${LEASE_DOCUMENT_LIMITS.maxBytes / (1024 * 1024)} MB each`}
                aria-label="Attach document"
              >
                <Paperclip className="h-4 w-4" />
              </Button>
              <select
                value={documentTask}
                onChange={(event) => setDocumentTask(event.target.value as AiDocumentTask)}
                disabled={!attachedDocuments.length || loading || extractingDocument}
                aria-label="Document task"
                className="max-w-36 rounded-md border bg-background px-2 text-xs"
              >
                <option value="review">Review</option>
                <option value="summarize">Summarize</option>
                <option value="extract_fields">Extract fields</option>
                <option value="compare">Compare docs</option>
                <option value="lease_draft">Lease draft</option>
                <option value="listing_draft">Listing draft</option>
                <option value="maintenance_draft">Maintenance draft</option>
                <option value="bank_statement_draft">Bank statement draft</option>
              </select>
              <Input
                placeholder={attachedDocuments.length ? "Tell the AI what to do with these documents" : "Try: 2 bedroom apartment for sale in Osu under 900000"}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSearch();
                  }
                }}
              />
              <Button
                onClick={handleSearch}
                disabled={loading || extractingDocument || (!searchQuery.trim() && !attachedDocuments.length) || (attachedDocuments.length > 0 && !documentConsent)}
                size="sm"
              >
                <Send className="w-4 h-4" />
              </Button>
            </div>
          </Card>

          {documentDraft && (
            <Card className="space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">Review AI draft before using it</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Verify every value against the source. AI drafts are not saved or sent until you choose an action.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void copyDocumentDraft()}
                  >
                    <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const url = URL.createObjectURL(new Blob([documentDraft], { type: "application/json" }));
                      const link = document.createElement("a");
                      link.href = url;
                      link.download = "ai-document-draft.txt";
                      link.click();
                      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                    }}
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Download
                  </Button>
                  <Button type="button" size="sm" onClick={() => void saveWorkspaceDraft()}>
                      Save reviewed draft
                  </Button>
                </div>
              </div>
              {parsedDocumentComparison ? (
                <div className="space-y-4">
                  <p className="text-sm">{parsedDocumentComparison.summary}</p>
                  {parsedDocumentComparison.changes.map((change, index) => (
                    <section key={`${change.topic}-${index}`} className="space-y-3 rounded-lg border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-medium">{change.topic}</h4>
                        <span className="text-xs text-muted-foreground">AI confidence estimate: {Math.round(change.confidence * 100)}%</span>
                      </div>
                      <div className="grid gap-3 md:grid-cols-2">
                        <div>
                          <p className="text-xs font-medium text-muted-foreground">Document 1</p>
                          <p className="text-sm">{change.documentAValue || "Not stated"}</p>
                          {change.evidenceA && <blockquote className="mt-1 border-s-2 ps-2 text-xs text-muted-foreground">“{change.evidenceA}”</blockquote>}
                        </div>
                        <div>
                          <p className="text-xs font-medium text-muted-foreground">Document 2</p>
                          <p className="text-sm">{change.documentBValue || "Not stated"}</p>
                          {change.evidenceB && <blockquote className="mt-1 border-s-2 ps-2 text-xs text-muted-foreground">“{change.evidenceB}”</blockquote>}
                        </div>
                      </div>
                      {change.impact && <p className="text-xs text-muted-foreground">Impact: {change.impact}</p>}
                    </section>
                  ))}
                  {parsedDocumentComparison.missingSections.length > 0 && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
                      <p className="text-sm font-medium">Missing or unmatched sections</p>
                      <ul className="mt-1 list-disc ps-5 text-xs text-muted-foreground">
                        {parsedDocumentComparison.missingSections.map((section, index) => <li key={`${section}-${index}`}>{section}</li>)}
                      </ul>
                    </div>
                  )}
                  <label className="block space-y-1.5 text-sm font-medium">
                    Editable comparison JSON
                    <textarea
                      aria-label="Editable AI comparison"
                      value={documentDraft}
                      onChange={(event) => setDocumentDraft(event.target.value)}
                      rows={8}
                      className="w-full rounded-lg border bg-background p-3 font-mono text-xs leading-relaxed"
                    />
                  </label>
                </div>
              ) : parsedDocumentDraft ? (
                <div className="space-y-4">
                  {parsedDocumentDraft.fields.map((field, index) => (
                    <div key={`${field.field}-${index}`} className="space-y-1.5 rounded-lg border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-sm font-medium" htmlFor={`ai-field-${index}`}>{field.field}</label>
                        <span className="text-xs text-muted-foreground">
                          AI confidence estimate: {Math.round(field.confidence * 100)}%
                          {field.page ? ` · page ${field.page}` : ""}
                        </span>
                      </div>
                      <Input
                        id={`ai-field-${index}`}
                        value={field.value}
                        placeholder="Not provided"
                        onChange={(event) => updateDocumentDraft((draft) => {
                          draft.fields[index].value = event.target.value;
                        })}
                        aria-label={`Edit ${field.field}`}
                      />
                      {field.conflict && (
                        <p className="text-xs font-medium text-amber-700">Conflicting values were found. Verify this field against the source.</p>
                      )}
                      {field.evidence && (
                        <blockquote className="border-s-2 ps-2 text-xs text-muted-foreground">
                          Source evidence: “{field.evidence}”
                        </blockquote>
                      )}
                    </div>
                  ))}
                  {parsedDocumentDraft.missingFields.length > 0 && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
                      <p className="text-sm font-medium">Missing information</p>
                      <ul className="mt-1 list-disc ps-5 text-xs text-muted-foreground">
                        {parsedDocumentDraft.missingFields.map((field, index) => <li key={`${field}-${index}`}>{field}</li>)}
                      </ul>
                    </div>
                  )}
                  <label className="block space-y-1.5 text-sm font-medium">
                    Draft text
                    <textarea
                      aria-label="Editable AI-generated draft text"
                      value={parsedDocumentDraft.draftText}
                      onChange={(event) => updateDocumentDraft((draft) => {
                        draft.draftText = event.target.value;
                      })}
                      rows={10}
                      className="w-full rounded-lg border bg-background p-3 font-mono text-xs leading-relaxed"
                    />
                  </label>
                </div>
              ) : (
                <textarea
                  aria-label="Editable AI-generated draft"
                  value={documentDraft}
                  onChange={(event) => setDocumentDraft(event.target.value)}
                  rows={12}
                  className="w-full rounded-lg border bg-background p-3 font-mono text-xs leading-relaxed"
                />
              )}
            </Card>
          )}

          {results.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Results ({results.length})</h3>
                <Badge variant="outline">Live listing search</Badge>
              </div>
              {results.map((result) => (
                <Card key={result.id} className="p-4">
                  <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <h4 className="font-semibold">
                          {result.property?.address || "Property listing"}
                        </h4>
                        <Badge variant="outline" className="capitalize">
                          {result.listing_type}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {result.property?.bedrooms ?? "N/A"} bed | {result.property?.bathrooms ?? "N/A"} bath |{" "}
                        {result.property?.city}, {result.property?.region}
                      </p>
                      <p className="text-lg font-bold mt-2">
                        GHS {result.price.toLocaleString()}
                        {result.listing_type === "rental" ? "/month" : ""}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => navigate(`/property/${result.id}`)}>
                      View
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold mb-4">Recommended for You</h2>
            <div className="space-y-3">
              {loadingRecommendations ? (
                <Card className="p-4 text-center text-muted-foreground">
                  <TrendingUp className="w-8 h-8 mx-auto mb-2 opacity-50 animate-pulse" />
                  <p className="text-sm">Loading recommendations...</p>
                </Card>
              ) : recommendations.length === 0 ? (
                <Card className="p-4 text-center text-muted-foreground">
                  <TrendingUp className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">Search a few times and recommendations will start to appear.</p>
                </Card>
              ) : (
                recommendations.map((recommendation) => (
                  <Card
                    key={recommendation.id}
                    className="p-3 cursor-pointer hover:border-primary transition-colors"
                    onClick={() => handleRecommendationClick(recommendation)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-semibold text-sm">
                          {recommendation.listing?.property?.address || "Recommended property"}
                        </h4>
                        <p className="text-xs text-muted-foreground mt-1">
                          {recommendation.reason || "Matches your recent search behavior."}
                        </p>
                        <p className="text-xs text-muted-foreground mt-2">
                          {recommendation.listing?.property?.city}, {recommendation.listing?.property?.region}
                        </p>
                      </div>
                      <Badge
                        variant={
                          recommendation.confidence_score > 0.8
                            ? "default"
                            : recommendation.confidence_score > 0.6
                              ? "secondary"
                              : "outline"
                        }
                      >
                        {Math.round((recommendation.confidence_score || 0) * 100)}%
                      </Badge>
                    </div>
                  </Card>
                ))
              )}
            </div>
          </div>

          <Card className="p-4 bg-secondary/50">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm">Prompt Ideas</h3>
            </div>
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li>3 bedroom rental in East Legon under 8000</li>
              <li>office space for sale in Accra</li>
              <li>family house with 4 bedrooms in Tema</li>
              <li>commercial property near Cantonments</li>
            </ul>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <Brain className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm">Copilot Workflows</h3>
            </div>
            <div className="flex flex-wrap gap-2 mb-4">
              <Button size="sm" variant="outline" onClick={() => handleWorkflowAction("follow_up")}>
                Draft Follow-up
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleWorkflowAction("summary")}>
                Summarize Intent
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleWorkflowAction("pricing")}>
                Pricing Angle
              </Button>
            </div>
            <div className="rounded-lg bg-secondary/40 p-3 min-h-[140px]">
              <p className="text-sm whitespace-pre-wrap text-muted-foreground">
                {workflowOutput || "Use the quick workflows to draft responses and next-step guidance from current search context."}
              </p>
            </div>
          </Card>

          {agencyInsights.length > 0 ? (
            <Card className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp className="w-4 h-4 text-primary" />
                <h3 className="font-semibold text-sm">Agency Insights</h3>
              </div>
              <div className="space-y-3">
                {agencyInsights.map((insight) => (
                  <div key={insight.title} className="rounded-lg border border-border p-3">
                    <p className="font-medium text-sm">{insight.title}</p>
                    <p className="text-xs text-muted-foreground mt-1">{insight.description}</p>
                    {Array.isArray(insight.suggestions) && insight.suggestions.length > 0 ? (
                      <ul className="mt-2 space-y-1 text-xs text-muted-foreground list-disc pl-4">
                        {insight.suggestions.slice(0, 3).map((suggestion: string) => (
                          <li key={suggestion}>{suggestion}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
      </OperationalQueryState>
    </WorkspacePageShell>
  );
}
