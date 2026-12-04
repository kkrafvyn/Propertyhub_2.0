import { describe, expect, it } from "vitest";
import {
  documentAiDraftToMarkdown,
  parseDocumentAiComparison,
  parseDocumentAiDraft,
} from "./document-ai-result";

describe("document AI draft validation", () => {
  it("accepts evidence-backed fields and flags contradictory values", () => {
    const result = parseDocumentAiDraft(JSON.stringify({
      fields: [
        { field: "Monthly rent", value: "GHS 2,000", evidence: "rent is GHS 2,000", confidence: 0.94, page: 2 },
        { field: "Monthly rent", value: "GHS 2,500", evidence: "revised rent GHS 2,500", confidence: 0.81, page: 5 },
      ],
      missing_fields: ["Tenant email"],
      draft_text: "Lease draft",
    }));

    expect(result?.fields.every((field) => field.conflict)).toBe(true);
    expect(result?.fields[0].page).toBe(2);
    expect(documentAiDraftToMarkdown(result!)).toContain("CONFLICT");
    expect(documentAiDraftToMarkdown(result!)).toContain("Evidence");
    expect(documentAiDraftToMarkdown(result!)).toContain("Tenant email");
  });

  it("rejects malformed or out-of-range confidence values", () => {
    expect(parseDocumentAiDraft("not json")).toBeNull();
    expect(parseDocumentAiDraft(JSON.stringify({
      fields: [{ field: "Rent", value: "100", evidence: "rent 100", confidence: 1.2 }],
    }))).toBeNull();
  });

  it("validates structured comparisons with paired evidence", () => {
    const result = parseDocumentAiComparison(JSON.stringify({
      summary: "The rent changed.",
      changes: [{
        topic: "Monthly rent",
        document_a_value: "GHS 2,000",
        document_b_value: "GHS 2,500",
        evidence_a: "rent is GHS 2,000",
        evidence_b: "rent is GHS 2,500",
        confidence: 0.9,
        impact: "Higher monthly cost",
      }],
      missing_sections: ["Guarantor"],
    }));

    expect(result?.changes[0].documentAValue).toBe("GHS 2,000");
    expect(result?.changes[0].evidenceB).toBe("rent is GHS 2,500");
    expect(result?.missingSections).toEqual(["Guarantor"]);
    expect(parseDocumentAiComparison(JSON.stringify({
      summary: "bad",
      changes: [{ topic: "rent", confidence: 1.1 }],
    }))).toBeNull();
  });
});
