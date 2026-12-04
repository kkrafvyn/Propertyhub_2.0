/** Extracts text or prepares scanned-page images locally; callers require consent before sending either to AI. */
export const LEASE_DOCUMENT_LIMITS = {
  maxBytes: 10 * 1024 * 1024,
  maxPages: 100,
  maxOcrPages: 50,
  maxCharacters: 500_000,
  timeoutMs: 30_000,
} as const;

export const LEASE_DOCUMENT_ACCEPT = '.pdf,.docx,.txt,.md';

export interface LeaseSourcePage {
  page: number;
  start: number;
  end: number;
}

export interface ExtractedLeaseDocument {
  title: string;
  extractedText: string;
  source: {
    fileName: string;
    sizeBytes: number;
    mediaType: string;
    sha256: string;
    method: 'pdf_text' | 'pdf_ocr_pending' | 'docx_text' | 'plain_text';
    confidence: number;
    extractedAt: string;
    pages: LeaseSourcePage[];
    pageCount?: number;
  };
  ocrImages?: Array<{ page: number; dataUrl: string }>;
  omittedOcrPages?: number;
}

export type ExtractionProgress = { message: string; page?: number; totalPages?: number };

export class LeaseExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LeaseExtractionError';
  }
}

function readableText(text: string): string {
  // Preserve extracted content for source references; normalization is limited to line endings.
  const normalized = text.replace(/\r\n?/g, '\n').trim();
  if (normalized.length > LEASE_DOCUMENT_LIMITS.maxCharacters) {
    throw new LeaseExtractionError('This document contains too much text. Use a document with at most 500,000 characters.');
  }
  if (/[\u0000-\u0008\u000b\u000e-\u001f]/.test(normalized) || normalized.includes('\ufffd')) {
    throw new LeaseExtractionError('The document contains unreadable text. Export it as UTF-8 text or a PDF with selectable text.');
  }
  if (normalized.length < 20 || (normalized.match(/\p{L}/gu)?.length || 0) < 10) {
    throw new LeaseExtractionError('There is not enough readable text to analyze. Use a PDF with selectable text, or paste the agreement text. Scanned documents need OCR first.');
  }
  return normalized;
}

export async function extractLeaseDocument(
  file: File,
  onProgress: (progress: ExtractionProgress) => void = () => {},
): Promise<ExtractedLeaseDocument> {
  if (!file || typeof file.arrayBuffer !== 'function') {
    throw new LeaseExtractionError('Select the actual lease file to extract its content.');
  }
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!['pdf', 'docx', 'txt', 'md'].includes(extension || '')) {
    throw new LeaseExtractionError('Supported files are PDF, DOCX, TXT, and Markdown. Scanned PDFs can use consented AI OCR in the AI Assistant.');
  }
  if (!file.size) throw new LeaseExtractionError('This file is empty. Select a document containing the agreement.');
  if (file.size > LEASE_DOCUMENT_LIMITS.maxBytes) {
    throw new LeaseExtractionError('This file exceeds the 10 MB limit. Upload a smaller document.');
  }

  onProgress({ message: 'Reading document…' });
  let bytes: ArrayBuffer;
  try {
    bytes = await file.arrayBuffer();
  } catch {
    throw new LeaseExtractionError('The file could not be read. Select it again or export a new copy.');
  }
  // Hash before passing data to PDF.js, which transfers the buffer to its worker.
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const sha256 = Array.from(new Uint8Array(hash), (value) => value.toString(16).padStart(2, '0')).join('');
  let extractedText: string;
  let pages: LeaseSourcePage[] = [];
  let ocrImages: Array<{ page: number; dataUrl: string }> | undefined;
  let omittedOcrPages = 0;
  let pageCount: number | undefined;

  if (extension === 'pdf') {
    if (new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') {
      throw new LeaseExtractionError('This file is not a readable PDF. Export a new PDF or upload the agreement as text.');
    }
    const result = await extractPdf(bytes, onProgress);
    extractedText = result.extractedText;
    pages = result.pages;
    ocrImages = result.ocrImages;
    omittedOcrPages = result.omittedOcrPages || 0;
    pageCount = result.pageCount;
  } else if (extension === 'docx') {
    onProgress({ message: 'Extracting Word document text…' });
    try {
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ arrayBuffer: bytes });
      extractedText = readableText(result.value);
    } catch (error) {
      if (error instanceof LeaseExtractionError) throw error;
      throw new LeaseExtractionError('The Word document could not be read. Save a new DOCX copy or export it as PDF.');
    }
  } else {
    try {
      const prefix = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
      const encoding = prefix[0] === 0xff && prefix[1] === 0xfe ? 'utf-16le'
        : prefix[0] === 0xfe && prefix[1] === 0xff ? 'utf-16be' : 'utf-8';
      extractedText = readableText(new TextDecoder(encoding, { fatal: true }).decode(bytes));
    } catch (error) {
      if (error instanceof LeaseExtractionError) throw error;
      throw new LeaseExtractionError('The text encoding could not be read. Save the document as UTF-8 TXT and try again.');
    }
  }

  onProgress({
    message: ocrImages?.length
      ? 'Scanned pages prepared for consented AI OCR.'
      : 'Text extracted. Checking clauses…',
  });
  return {
    title: file.name.replace(/\.[^.]+$/, ''),
    extractedText,
    ...(ocrImages ? { ocrImages } : {}),
    ...(omittedOcrPages ? { omittedOcrPages } : {}),
    source: {
      fileName: file.name,
      sizeBytes: file.size,
      mediaType: extension === 'pdf' ? 'application/pdf'
        : extension === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : 'text/plain',
      sha256,
      method: ocrImages ? 'pdf_ocr_pending' : extension === 'pdf' ? 'pdf_text' : extension === 'docx' ? 'docx_text' : 'plain_text',
      confidence: ocrImages ? 0 : extractionConfidence(extractedText, pages.length),
      extractedAt: new Date().toISOString(),
      pages,
      ...(pageCount ? { pageCount } : {}),
    },
  };
}

function extractionConfidence(text: string, pageCount: number): number {
  const letters = text.match(/\p{L}/gu)?.length || 0;
  const words = text.split(/\s+/).filter(Boolean).length;
  const pageFactor = pageCount > 0 ? Math.min(1, pageCount / 2) : 1;
  return Number(Math.min(1, 0.55 + Math.min(0.25, letters / 4000) + Math.min(0.15, words / 2000) + pageFactor * 0.05).toFixed(2));
}

async function extractPdf(bytes: ArrayBuffer, onProgress: (progress: ExtractionProgress) => void): Promise<{
  extractedText: string;
  pages: LeaseSourcePage[];
  ocrImages?: Array<{ page: number; dataUrl: string }>;
  omittedOcrPages?: number;
  pageCount?: number;
}> {
  const { extractPdfPlainText, PdfTextError } = await import('./document-text/pdf-text');
  try {
    const { text, pageCount, scannedPages, pageRanges } = await extractPdfPlainText(
      bytes,
      (p) => onProgress({ message: p.message, page: p.page, totalPages: p.totalPages }),
      {
        maxPages: LEASE_DOCUMENT_LIMITS.maxPages,
        maxCharacters: LEASE_DOCUMENT_LIMITS.maxCharacters,
        timeoutMs: LEASE_DOCUMENT_LIMITS.timeoutMs,
        collectScannedPages: true,
      },
    );
    const pages = pageRanges;
    const extractedText = scannedPages.length ? text.trim() : readableText(text);
    if (scannedPages.length) {
      const ocrResult = await renderScannedPdfPages(bytes, onProgress, scannedPages);
      return {
        extractedText,
        pages,
        ocrImages: ocrResult.images,
        omittedOcrPages: Math.max(0, scannedPages.length - ocrResult.images.length),
        pageCount,
      };
    }
    return { extractedText, pages, pageCount };
  } catch (error) {
    if (error instanceof PdfTextError) {
      throw new LeaseExtractionError(error.message);
    }
    throw error;
  }
}

async function renderScannedPdfPages(
  bytes: ArrayBuffer,
  onProgress: (progress: ExtractionProgress) => void,
  scannedPages: number[],
): Promise<{ images: Array<{ page: number; dataUrl: string }> }> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: false,
    disableFontFace: true,
    stopAtErrors: true,
    useWorkerFetch: false,
  });

  try {
    const pdf = await task.promise;
    const pagesToRender = scannedPages.slice(0, LEASE_DOCUMENT_LIMITS.maxOcrPages);
    const images: Array<{ page: number; dataUrl: string }> = [];
    for (const pageNumber of pagesToRender) {
      onProgress({ message: `Preparing scanned page ${pageNumber} of ${pdf.numPages} for AI OCR…`, page: pageNumber, totalPages: pdf.numPages });
      const page = await pdf.getPage(pageNumber);
      try {
        const initialViewport = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(1.25, 1200 / initialViewport.width) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) throw new LeaseExtractionError('This browser could not prepare scanned pages for OCR.');
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        images.push({ page: pageNumber, dataUrl: canvas.toDataURL('image/jpeg', 0.62) });
        canvas.width = 0;
        canvas.height = 0;
      } finally {
        page.cleanup();
      }
    }
    if (!images.length) throw new LeaseExtractionError('No pages were available for OCR.');
    return { images };
  } catch (error) {
    if (error instanceof LeaseExtractionError) throw error;
    throw new LeaseExtractionError('The scanned PDF could not be prepared for OCR. Try a smaller, unlocked PDF.');
  } finally {
    await task.destroy();
  }
}
