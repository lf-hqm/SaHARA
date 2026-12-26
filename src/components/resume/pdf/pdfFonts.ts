import { Font } from '@react-pdf/renderer';
import {
  resumePdfHyphenationCallback,
  type ResumePdfFontFamilyId,
} from '../../../shared/resumePdfModel';

/**
 * Resolves local open-source font paths for both browser runtime (`/fonts/...`)
 * and Node.js automated PDF verification tests (`public/fonts/...`).
 * Zero external CDN or third-party font URLs are ever fetched.
 */
function resolveLocalFontSrc(filename: string): string {
  if (typeof window !== 'undefined' && typeof window.location?.origin === 'string') {
    return `${window.location.origin}/fonts/${filename}`;
  }
  // Node.js execution path (automated PDF verification tests)
  const cwd =
    typeof process !== 'undefined' && typeof process.cwd === 'function'
      ? process.cwd()
      : '.';
  return `${cwd}/public/fonts/${filename}`;
}

let baseFontsRegistered = false;
let unicodeFallbackRegistered = false;
let hyphenationRegistered = false;

/**
 * Registers all five legally redistributable open-source local font families
 * (`NotoSans`, `NotoSerif`, `LiberationSans`, `LiberationSerif`, `JetBrainsMono`)
 * and optionally registers the on-demand BMP Unicode/CJK fallback (`UnifontFallback`)
 * only when the resume document contains non-Latin/CJK characters (e.g., 沙巴大学).
 */
export function ensureResumePdfFontsRegistered(needsUnicodeFallback = false): void {
  if (!hyphenationRegistered) {
    Font.registerHyphenationCallback(resumePdfHyphenationCallback);
    hyphenationRegistered = true;
  }

  if (!baseFontsRegistered) {
    Font.register({
      family: 'NotoSans',
      fonts: [
        { src: resolveLocalFontSrc('NotoSans-Regular.ttf'), fontWeight: 400, fontStyle: 'normal' },
        { src: resolveLocalFontSrc('NotoSans-Bold.ttf'), fontWeight: 700, fontStyle: 'normal' },
        { src: resolveLocalFontSrc('NotoSans-Italic.ttf'), fontWeight: 400, fontStyle: 'italic' },
        {
          src: resolveLocalFontSrc('NotoSans-BoldItalic.ttf'),
          fontWeight: 700,
          fontStyle: 'italic',
        },
      ],
    });

    Font.register({
      family: 'NotoSerif',
      fonts: [
        { src: resolveLocalFontSrc('NotoSerif-Regular.ttf'), fontWeight: 400, fontStyle: 'normal' },
        { src: resolveLocalFontSrc('NotoSerif-Bold.ttf'), fontWeight: 700, fontStyle: 'normal' },
        { src: resolveLocalFontSrc('NotoSerif-Italic.ttf'), fontWeight: 400, fontStyle: 'italic' },
        {
          src: resolveLocalFontSrc('NotoSerif-BoldItalic.ttf'),
          fontWeight: 700,
          fontStyle: 'italic',
        },
      ],
    });

    Font.register({
      family: 'LiberationSans',
      fonts: [
        {
          src: resolveLocalFontSrc('LiberationSans-Regular.ttf'),
          fontWeight: 400,
          fontStyle: 'normal',
        },
        {
          src: resolveLocalFontSrc('LiberationSans-Bold.ttf'),
          fontWeight: 700,
          fontStyle: 'normal',
        },
        {
          src: resolveLocalFontSrc('LiberationSans-Italic.ttf'),
          fontWeight: 400,
          fontStyle: 'italic',
        },
        {
          src: resolveLocalFontSrc('LiberationSans-BoldItalic.ttf'),
          fontWeight: 700,
          fontStyle: 'italic',
        },
      ],
    });

    Font.register({
      family: 'LiberationSerif',
      fonts: [
        {
          src: resolveLocalFontSrc('LiberationSerif-Regular.ttf'),
          fontWeight: 400,
          fontStyle: 'normal',
        },
        {
          src: resolveLocalFontSrc('LiberationSerif-Bold.ttf'),
          fontWeight: 700,
          fontStyle: 'normal',
        },
        {
          src: resolveLocalFontSrc('LiberationSerif-Italic.ttf'),
          fontWeight: 400,
          fontStyle: 'italic',
        },
        {
          src: resolveLocalFontSrc('LiberationSerif-BoldItalic.ttf'),
          fontWeight: 700,
          fontStyle: 'italic',
        },
      ],
    });

    Font.register({
      family: 'JetBrainsMono',
      fonts: [
        {
          src: resolveLocalFontSrc('JetBrainsMono-Regular.ttf'),
          fontWeight: 400,
          fontStyle: 'normal',
        },
        {
          src: resolveLocalFontSrc('JetBrainsMono-Bold.ttf'),
          fontWeight: 700,
          fontStyle: 'normal',
        },
        {
          src: resolveLocalFontSrc('JetBrainsMono-Regular.ttf'),
          fontWeight: 400,
          fontStyle: 'italic',
        },
        {
          src: resolveLocalFontSrc('JetBrainsMono-Bold.ttf'),
          fontWeight: 700,
          fontStyle: 'italic',
        },
      ],
    });

    baseFontsRegistered = true;
  }

  if (needsUnicodeFallback && !unicodeFallbackRegistered) {
    const unifontSrc = resolveLocalFontSrc('unifont.otf');
    Font.register({
      family: 'UnifontFallback',
      fonts: [
        { src: unifontSrc, fontWeight: 400, fontStyle: 'normal' },
        { src: unifontSrc, fontWeight: 700, fontStyle: 'normal' },
        { src: unifontSrc, fontWeight: 400, fontStyle: 'italic' },
        { src: unifontSrc, fontWeight: 700, fontStyle: 'italic' },
      ],
    });
    unicodeFallbackRegistered = true;
  }
}

/**
 * Returns a single font family or a fallback chain including `UnifontFallback`
 * when CJK or other non-Latin Unicode scripts are present in the document.
 */
export function resolvePdfFontFamily(
  primary: ResumePdfFontFamilyId,
  needsUnicodeFallback: boolean
): string | string[] {
  return needsUnicodeFallback ? [primary, 'UnifontFallback'] : primary;
}
