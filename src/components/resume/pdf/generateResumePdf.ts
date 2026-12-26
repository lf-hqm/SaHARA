import React from 'react';
import { pdf } from '@react-pdf/renderer';
import type { ResumePdfDocumentModel } from '../../../shared/resumePdfModel';
import { ensureResumePdfFontsRegistered } from './pdfFonts';
import { ResumePdfDocument } from './ResumePdfDocument';

export class PdfUnsupportedCharactersError extends Error {
  readonly unsupportedCharacters: string[];

  constructor(chars: string[]) {
    super(`Unsupported PDF characters detected: ${chars.join(' ')}`);
    this.name = 'PdfUnsupportedCharactersError';
    this.unsupportedCharacters = chars;
  }
}

export interface GeneratedPdfBlobResult {
  blob: Blob;
  filename: string;
  byteLength: number;
}

/**
 * Generates a real, selectable-text PDF Blob locally in the browser using
 * `@react-pdf/renderer` and local open-source fonts.
 *
 * - Never submits resume content over the network.
 * - Never stores PDFs on the server or in browser storage.
 * - Refuses to silently output tofu/missing-glyph boxes when non-BMP characters
 *   outside the embedded font coverage are present.
 */
export async function generateResumePdfBlob(
  model: ResumePdfDocumentModel
): Promise<GeneratedPdfBlobResult> {
  if (model.unicode.unsupportedCharacters.length > 0) {
    throw new PdfUnsupportedCharactersError(model.unicode.unsupportedCharacters);
  }

  ensureResumePdfFontsRegistered(model.unicode.needsUnicodeFallback);

  const instance = pdf(React.createElement(ResumePdfDocument, { model }) as any);
  const rawBlob = await instance.toBlob();

  if (!rawBlob || rawBlob.size === 0) {
    throw new Error('Generated PDF document was empty.');
  }

  // Ensure exact application/pdf MIME type and verify valid %PDF- signature
  const headerSlice = await rawBlob.slice(0, 8).text();
  if (!headerSlice.startsWith('%PDF-')) {
    throw new Error('Generated file did not contain a valid PDF signature.');
  }

  const typedBlob =
    rawBlob.type === 'application/pdf'
      ? rawBlob
      : new Blob([rawBlob], { type: 'application/pdf' });

  return {
    blob: typedBlob,
    filename: model.filename,
    byteLength: typedBlob.size,
  };
}

export interface ManagedDownloadHandle {
  revokeNow: () => void;
}

/**
 * Triggers a browser-compatible download for a locally generated PDF Blob.
 *
 * - Creates an ephemeral Object URL ONLY at download initiation time.
 * - Never stores the URL in localStorage/sessionStorage.
 * - Revokes the URL after a generous handoff window (60s) so slow mobile browsers
 *   have time to accept the download, and returns `revokeNow()` for immediate cleanup
 *   on component unmount, account switch, or demo workspace reset.
 */
export function triggerBrowserPdfDownload(
  blob: Blob,
  filename: string,
  revokeDelayMs = 60_000
): ManagedDownloadHandle {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('Browser document environment is required to initiate a PDF download.');
  }
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('Browser Object URL API is unavailable.');
  }

  const objectUrl = URL.createObjectURL(blob);
  let revoked = false;

  const revokeNow = () => {
    if (revoked) return;
    revoked = true;
    window.clearTimeout(timerId);
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {
      // Ignore already-revoked URL errors
    }
  };

  const timerId = window.setTimeout(revokeNow, revokeDelayMs);

  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';

  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    if (anchor.parentNode) {
      anchor.parentNode.removeChild(anchor);
    }
  }

  return { revokeNow };
}
