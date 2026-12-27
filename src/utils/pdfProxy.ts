/**
 * Optional client-side PDF proxy configuration for static GitHub Pages builds.
 * Stored purely in localStorage (or defaulted via VITE_PDF_PROXY_URL at build time).
 */

export const PDF_PROXY_STORAGE_KEY = 'civilsatlas-pdf-proxy-url';

export function validatePdfProxyUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(isLocal && parsed.protocol === 'http:')) {
    return null;
  }
  // Normalize trailing slash so ?url= joins cleanly
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${cleanPath}`;
}

export function getConfiguredPdfProxyUrl(): string {
  try {
    const saved = localStorage.getItem(PDF_PROXY_STORAGE_KEY);
    if (saved) {
      const valid = validatePdfProxyUrl(saved);
      if (valid) return valid;
    }
  } catch {
    // ignore storage errors
  }
  const envDefault = import.meta.env.VITE_PDF_PROXY_URL as string | undefined;
  return envDefault ? validatePdfProxyUrl(envDefault) || '' : '';
}

export function saveConfiguredPdfProxyUrl(raw: string): { ok: boolean; normalized: string; error?: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    try {
      localStorage.removeItem(PDF_PROXY_STORAGE_KEY);
    } catch {
      // ignore
    }
    return { ok: true, normalized: '' };
  }
  const normalized = validatePdfProxyUrl(trimmed);
  if (!normalized) {
    return {
      ok: false,
      normalized: '',
      error: 'Enter a valid HTTPS proxy URL (e.g. https://your-worker.workers.dev).',
    };
  }
  try {
    localStorage.setItem(PDF_PROXY_STORAGE_KEY, normalized);
  } catch {
    // ignore
  }
  return { ok: true, normalized };
}

export function buildProxiedPdfUrl(targetUrl: string, proxyBase: string): string {
  return `${proxyBase}?url=${encodeURIComponent(targetUrl)}`;
}

export function extractDriveId(rawUrl: string): string | null {
  const m =
    rawUrl.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
    rawUrl.match(/drive\.google\.com\/open\?id=([^&#]+)/i) ||
    rawUrl.match(/drive\.google\.com\/uc\?(?:.*&)?id=([^&#]+)/i);
  return m ? decodeURIComponent(m[1]) : null;
}

export function getDriveDirectDownloadUrl(rawUrl: string): string | null {
  const id = extractDriveId(rawUrl);
  if (!id) return null;
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;
}

export function getGoogleDocsViewerUrl(rawUrl: string): string {
  const base = rawUrl.split('#')[0];
  return `https://docs.google.com/viewer?url=${encodeURIComponent(base)}&embedded=false`;
}

/**
 * Picks a short searchable phrase from a question prompt so users can paste it
 * into Find-in-page inside Google Drive or a mobile PDF viewer.
 */
export function buildSearchPhrase(questionText: string): string {
  const cleaned = String(questionText || '')
    .replace(/^Q\.?\s*\d+[).:\s-]*/i, '')
    .replace(/^[“"'`(]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const words = cleaned.split(' ').slice(0, 6);
  return words.join(' ').replace(/[.,;:!?]+$/, '');
}
