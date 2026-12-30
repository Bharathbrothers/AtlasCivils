/**
 * Stores compact human-readable metadata (title, subtitle, url, page) alongside
 * marked progress keys so the Progress Dashboard and Google Sheets MarkedItems
 * tab show readable names and links instead of raw URLs/keys.
 */

export const PROGRESS_META_KEY = 'civilsatlas-progress-meta-v1';
export const MAX_META_ENTRIES = 2000;

export interface ProgressItemMeta {
  title: string;
  subtitle?: string;
  url?: string;
  page?: number;
  updatedAt?: string;
}

export type ProgressMetaMap = Record<string, ProgressItemMeta>;

export function loadProgressMeta(): ProgressMetaMap {
  try {
    const raw = localStorage.getItem(PROGRESS_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as ProgressMetaMap)
      : {};
  } catch {
    return {};
  }
}

export function saveProgressMeta(map: ProgressMetaMap): void {
  try {
    const entries = Object.entries(map);
    const trimmed =
      entries.length > MAX_META_ENTRIES
        ? Object.fromEntries(
            entries
              .sort((a, b) => String(b[1]?.updatedAt || '').localeCompare(String(a[1]?.updatedAt || '')))
              .slice(0, MAX_META_ENTRIES),
          )
        : map;
    localStorage.setItem(PROGRESS_META_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

export function mergeProgressMeta(
  current: ProgressMetaMap,
  incoming: ProgressMetaMap,
): ProgressMetaMap {
  return { ...current, ...incoming };
}

export type ProgressModule =
  | 'Topper Questions'
  | 'Topper Booklets'
  | 'GS Bank'
  | 'Sociology Questions'
  | 'Sociology Booklets'
  | 'Optional Questions'
  | 'Optional Booklets'
  | 'Essay'
  | 'Mock & Studio'
  | 'Other';

export interface ClassifiedProgressKey {
  module: ProgressModule;
  unit: 'question' | 'booklet' | 'essay' | 'item';
  label: string;
  url: string;
  page?: number;
}

function shortTextHash(text: string): string {
  const s = String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).slice(0, 6);
}

/**
 * Generates a unique question-level progress key scoped to URL + page + question text,
 * so multiple sub-questions starting on the same PDF page never mark each other.
 */
export function makeQuestionProgressKey(
  prefix: 'optq' | 'socq',
  url: string,
  page: number,
  questionText: string,
): string {
  const p = Math.max(1, Number(page) || 1);
  return `${prefix}:${url}#p${p}:q${shortTextHash(questionText)}`;
}

/**
 * Returns true if a progress key targets a single question rather than an entire booklet/PDF.
 */
export function isQuestionProgressKey(key: string): boolean {
  const k = String(key || '');
  return (
    k.startsWith('ans:') ||
    k.startsWith('optq:') ||
    k.startsWith('socq:') ||
    k.startsWith('gs:') ||
    k.startsWith('gs-') ||
    k.startsWith('mock:') ||
    k.startsWith('hist:') ||
    k.startsWith('q:')
  );
}

/**
 * Resolves the PDF/booklet-level key used when marking an entire PDF link as broken,
 * so a single broken mark applies across every question pointing to that URL.
 */
export function getBrokenPdfKey(itemKey: string, url: string): string {
  const u = String(url || '').trim();
  const k = String(itemKey || '');
  if (!u) return k;
  if (k.startsWith('ans:') || k.startsWith('copy:')) return `copy:${u}`;
  if (k.startsWith('optq:') || k.startsWith('opt:')) return `opt:${u}`;
  if (k.startsWith('socq:') || k.startsWith('soc:')) return `soc:${u}`;
  return `link:${u}`;
}

export function prettifyUrlFilename(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    if (/drive\.google\.com/i.test(u.hostname)) {
      const m = u.pathname.match(/\/d\/([^/]+)/i) || u.search.match(/[?&]id=([^&]+)/i);
      return m ? `Google Drive PDF (${m[1].slice(0, 10)}…)` : 'Google Drive PDF';
    }
    const seg = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
    const clean = seg.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim();
    return clean ? clean.slice(0, 90) : u.hostname;
  } catch {
    return rawUrl.slice(0, 90);
  }
}

export function classifyProgressKey(key: string, meta?: ProgressItemMeta): ClassifiedProgressKey {
  const k = String(key || '');
  let module: ProgressModule = 'Other';
  let unit: ClassifiedProgressKey['unit'] = 'item';
  let url = meta?.url || '';
  let label = meta?.title || '';
  let page = meta?.page ? Number(meta.page) : undefined;

  if (k.startsWith('ans:')) {
    module = 'Topper Questions';
    unit = 'question';
    const raw = k.slice(4);
    const pageMatch = raw.match(/#p(\d+)(?::q[a-z0-9]+)?$/i);
    const baseUrl = pageMatch ? raw.slice(0, -pageMatch[0].length) : raw;
    const keyPage = pageMatch ? Number(pageMatch[1]) : undefined;
    if (!page && keyPage) page = keyPage;
    if (!url && /^https?:\/\//i.test(baseUrl)) url = baseUrl;
    if (!label) {
      label = `${prettifyUrlFilename(baseUrl)}${page ? ` (p.${page})` : ''}`;
    }
  } else if (k.startsWith('copy:')) {
    module = 'Topper Booklets';
    unit = 'booklet';
    const raw = k.slice(5);
    if (!url && /^https?:\/\//i.test(raw)) url = raw;
    if (!label) label = prettifyUrlFilename(raw);
  } else if (k.startsWith('socq:')) {
    module = 'Sociology Questions';
    unit = 'question';
    const raw = k.slice(5);
    const pageMatch = raw.match(/#p(\d+)(?::q[a-z0-9]+)?$/i);
    const baseUrl = pageMatch ? raw.slice(0, -pageMatch[0].length) : raw;
    const keyPage = pageMatch ? Number(pageMatch[1]) : undefined;
    if (!page && keyPage) page = keyPage;
    if (!url && /^https?:\/\//i.test(baseUrl)) url = baseUrl;
    if (!label) {
      label = `${prettifyUrlFilename(baseUrl)}${page ? ` (p.${page})` : ''}`;
    }
  } else if (k.startsWith('soc:')) {
    module = 'Sociology Booklets';
    unit = 'booklet';
    const raw = k.slice(4);
    if (!url && /^https?:\/\//i.test(raw)) url = raw;
    if (!label) label = prettifyUrlFilename(raw);
  } else if (k.startsWith('optq:')) {
    module = 'Optional Questions';
    unit = 'question';
    const raw = k.slice(5);
    const pageMatch = raw.match(/#p(\d+)(?::q[a-z0-9]+)?$/i);
    const baseUrl = pageMatch ? raw.slice(0, -pageMatch[0].length) : raw;
    const keyPage = pageMatch ? Number(pageMatch[1]) : undefined;
    if (!page && keyPage) page = keyPage;
    if (!url && /^https?:\/\//i.test(baseUrl)) url = baseUrl;
    if (!label) {
      label = `${prettifyUrlFilename(baseUrl)}${page ? ` (p.${page})` : ''}`;
    }
  } else if (k.startsWith('opt:')) {
    module = 'Optional Booklets';
    unit = 'booklet';
    const raw = k.slice(4);
    if (!url && /^https?:\/\//i.test(raw)) url = raw;
    if (!label) label = prettifyUrlFilename(raw);
  } else if (k.startsWith('essay-hw:') || k.startsWith('essay-ty:') || k.startsWith('essay:')) {
    module = 'Essay';
    unit = 'essay';
    if (!label) {
      const kind = k.startsWith('essay-hw:') ? 'Handwritten' : k.startsWith('essay-ty:') ? 'Typed' : 'Essay';
      label = `${kind} Essay (${k.split(':').slice(1).join(':')})`;
    }
  } else if (k.startsWith('mock:') || k.startsWith('hist:')) {
    module = 'Mock & Studio';
    unit = 'question';
    if (!label) label = `Practice item (${k.split(':').slice(1).join(':').slice(0, 28)})`;
  } else if (k.startsWith('gs:') || k.startsWith('gs-')) {
    module = 'GS Bank';
    unit = 'question';
    if (!label) label = `GS question (${k.slice(3).slice(0, 32)})`;
  } else if (k.startsWith('q:')) {
    const rest = k.slice(2);
    unit = 'question';
    if (/^gs/i.test(rest)) module = 'GS Bank';
    else if (/^soc/i.test(rest)) module = 'Sociology Questions';
    else if (/^opt/i.test(rest)) module = 'Optional Questions';
    else module = 'Topper Questions';
    if (!label) label = `Question (${rest.slice(0, 36)})`;
  } else if (k.startsWith('topper:')) {
    module = 'Topper Booklets';
    unit = 'booklet';
    if (!label) label = k.slice(7).replace(/[-_]+/g, ' ');
  } else if (k.startsWith('link:')) {
    module = 'Other';
    unit = 'booklet';
    const raw = k.slice(5);
    if (!url && /^https?:\/\//i.test(raw)) url = raw;
    if (!label) label = prettifyUrlFilename(raw);
  } else if (/^https?:\/\//i.test(k)) {
    module = 'Topper Booklets';
    unit = 'booklet';
    if (!url) url = k;
    if (!label) label = prettifyUrlFilename(k);
  } else {
    if (/^gs/i.test(k)) {
      module = 'GS Bank';
      unit = 'question';
    } else if (/^socq/i.test(k)) {
      module = 'Sociology Questions';
      unit = 'question';
    } else if (/^soc/i.test(k)) {
      module = 'Sociology Booklets';
      unit = 'booklet';
    } else if (/^optq/i.test(k)) {
      module = 'Optional Questions';
      unit = 'question';
    } else if (/^opt/i.test(k)) {
      module = 'Optional Booklets';
      unit = 'booklet';
    }
    if (!label) label = k.slice(0, 72);
  }

  return { module, unit, label: label || k, url, page };
}
