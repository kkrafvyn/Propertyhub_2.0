export interface DocumentAiField {
  field: string;
  value: string;
  evidence: string;
  confidence: number;
  page?: number;
  conflict?: boolean;
}

export interface DocumentAiDraft {
  fields: DocumentAiField[];
  missingFields: string[];
  draftText: string;
}

export interface DocumentAiComparison {
  summary: string;
  missingSections: string[];
  changes: Array<{
    topic: string;
    documentAValue: string;
    documentBValue: string;
    evidenceA: string;
    evidenceB: string;
    confidence: number;
    impact: string;
  }>;
}

function stripJsonFence(value: string) {
  return value.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
}

export function parseDocumentAiDraft(value: string): DocumentAiDraft | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonFence(value));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.fields)) return null;
  const fields: DocumentAiField[] = [];
  for (const candidate of record.fields) {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return null;
    const field = candidate as Record<string, unknown>;
    if (
      typeof field.field !== "string" ||
      typeof field.value !== "string" ||
      typeof field.evidence !== "string" ||
      typeof field.confidence !== "number" ||
      !Number.isFinite(field.confidence) ||
      field.confidence < 0 ||
      field.confidence > 1 ||
      (field.page !== undefined && (!Number.isInteger(field.page) || Number(field.page) < 1))
    ) return null;
    fields.push({
      field: field.field.slice(0, 100),
      value: field.value.slice(0, 2000),
      evidence: field.evidence.slice(0, 1000),
      confidence: field.confidence,
      ...(field.page === undefined ? {} : { page: Number(field.page) }),
    });
  }

  const valuesByField = new Map<string, Set<string>>();
  for (const field of fields) {
    const key = field.field.trim().toLowerCase();
    const values = valuesByField.get(key) || new Set<string>();
    if (field.value.trim()) values.add(field.value.trim().toLowerCase());
    valuesByField.set(key, values);
  }
  for (const field of fields) {
    field.conflict = (valuesByField.get(field.field.trim().toLowerCase())?.size || 0) > 1;
  }

  return {
    fields,
    missingFields: Array.isArray(record.missing_fields)
      ? record.missing_fields.filter((item): item is string => typeof item === "string").slice(0, 100)
      : [],
    draftText: typeof record.draft_text === "string" ? record.draft_text.slice(0, 50_000) : "",
  };
}

export function parseDocumentAiComparison(value: string): DocumentAiComparison | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonFence(value));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  if (typeof record.summary !== "string" || !Array.isArray(record.changes)) return null;
  const changes: DocumentAiComparison["changes"] = [];
  for (const candidate of record.changes.slice(0, 100)) {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return null;
    const change = candidate as Record<string, unknown>;
    if (
      typeof change.topic !== "string" ||
      typeof change.document_a_value !== "string" ||
      typeof change.document_b_value !== "string" ||
      typeof change.evidence_a !== "string" ||
      typeof change.evidence_b !== "string" ||
      typeof change.impact !== "string" ||
      typeof change.confidence !== "number" ||
      !Number.isFinite(change.confidence) ||
      change.confidence < 0 ||
      change.confidence > 1
    ) return null;
    changes.push({
      topic: change.topic.slice(0, 200),
      documentAValue: change.document_a_value.slice(0, 2_000),
      documentBValue: change.document_b_value.slice(0, 2_000),
      evidenceA: change.evidence_a.slice(0, 1_000),
      evidenceB: change.evidence_b.slice(0, 1_000),
      confidence: change.confidence,
      impact: change.impact.slice(0, 1_000),
    });
  }
  return {
    summary: record.summary.slice(0, 20_000),
    missingSections: Array.isArray(record.missing_sections)
      ? record.missing_sections.filter((item): item is string => typeof item === "string").slice(0, 100)
      : [],
    changes,
  };
}

export function documentAiDraftToMarkdown(draft: DocumentAiDraft) {
  return [
    draft.draftText.trim(),
    draft.fields.length
      ? [
          "## Extracted fields",
          ...draft.fields.map((field) =>
            `- **${field.field}:** ${field.value || "Not provided"} (${Math.round(field.confidence * 100)}% confidence${field.page ? `, page ${field.page}` : ""})${field.conflict ? " — CONFLICT: verify against source" : ""}${field.evidence ? `\n  - Evidence: “${field.evidence}”` : ""}`
          ),
        ].join("\n")
      : "",
    draft.missingFields.length
      ? ["## Missing information", ...draft.missingFields.map((field) => `- ${field}`)].join("\n")
      : "",
  ].filter(Boolean).join("\n\n");
}
