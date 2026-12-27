import fs from 'fs';
import path from 'path';

const BUNDLED_MAP_PATH = path.resolve(process.cwd(), 'server', 'vision-map.json');
const BUNDLED_TAC_PATH = path.resolve(process.cwd(), 'server', 'vision-tac.json');
const RUNTIME_MAP_PATH = path.resolve(process.cwd(), '.cache', 'beprep-data', 'vision-url-map.json');
const TAC_LIVE_URL = 'https://visionias.in/_public/resources/tac.json';

type TacTuple = [name: string, year: string, subject: string, hash: string];

const filenameToHash = new Map<string, string>();
const knownPublicHashes = new Set<string>();
const tacByTopper = new Map<string, TacTuple[]>();
const checkedHashes = new Set<string>();
const inflightResolves = new Map<string, Promise<string | null>>();

let initialized = false;

export function registerKnownPublicHashFromUrl(rawUrl: string) {
  const m = String(rawUrl || '').match(/^https?:\/\/(?:www\.)?visionias\.in\/_public\/assets\/([0-9a-f]{64})\.pdf$/i);
  if (m) knownPublicHashes.add(m[1].toLowerCase());
}

function normName(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\bair\s*\d+\b/g, ' ')
    .replace(/\brank\s*\d+\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normSubject(s: string): string {
  const sl = String(s || '').toLowerCase();
  if (sl.includes('ethics') || sl === 'gs4' || sl === 'gs 4') return 'gs4';
  if (sl.includes('essay')) return 'essay';
  if (sl.includes('general studies - ii') || sl === 'gs2' || sl === 'gs 2') return 'gs2';
  if (sl.includes('general studies - iii') || sl === 'gs3' || sl === 'gs 3') return 'gs3';
  if (sl === 'general studies' || sl === 'gs1' || sl === 'gs 1') return 'gs1';
  if (sl.includes('sociology')) return 'sociology';
  if (sl.includes('psir') || sl.includes('political')) return 'psir';
  if (sl.includes('anthropology')) return 'anthropology';
  if (sl.includes('geography')) return 'geography';
  if (sl.includes('history')) return 'history';
  if (sl.includes('philosophy')) return 'philosophy';
  if (sl.includes('public administration') || sl.includes('pub ad')) return 'public administration';
  if (sl.includes('mathematics') || sl.includes('maths')) return 'mathematics';
  if (sl.includes('psychology')) return 'psychology';
  return sl.trim();
}

export function extractVisionFilename(rawUrl: string): string | null {
  const m = String(rawUrl || '').match(/^https?:\/\/cdn\.visionias\.in\/toppersanswerbooklet\/([^/?#]+)/i);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]).trim().toLowerCase();
  } catch {
    return m[1].trim().toLowerCase();
  }
}

export function extractTopperFromVisionFilename(filename: string): string {
  // e.g. 77a71-661968_4512_akansh_dhull_rank_03.pdf -> akansh dhull
  const base = filename.replace(/\.pdf$/i, '');
  const m = base.match(/^[a-z0-9]+-\d+_\d+_(.+?)(?:_rank[-_ ]?\d+)?$/i);
  if (m) return normName(m[1]);
  const m2 = base.match(/_([a-z][a-z_\- ]+?)(?:_rank[-_ ]?\d+)?$/i);
  return m2 ? normName(m2[1]) : '';
}

function indexTacEntries(entries: TacTuple[]) {
  tacByTopper.clear();
  for (const tuple of entries) {
    const k = normName(tuple[0]);
    if (!k) continue;
    let list = tacByTopper.get(k);
    if (!list) {
      list = [];
      tacByTopper.set(k, list);
    }
    list.push(tuple);
  }
}

export function initVisionResolver() {
  if (initialized) return;
  initialized = true;

  for (const mapFile of [BUNDLED_MAP_PATH, RUNTIME_MAP_PATH]) {
    try {
      if (fs.existsSync(mapFile)) {
        const parsed = JSON.parse(fs.readFileSync(mapFile, 'utf8')) as Record<string, string>;
        for (const [fn, hash] of Object.entries(parsed)) {
          if (fn && /^[0-9a-f]{64}$/i.test(hash)) {
            filenameToHash.set(fn.toLowerCase(), hash.toLowerCase());
          }
        }
      }
    } catch {
      // ignore corrupted map file
    }
  }

  try {
    if (fs.existsSync(BUNDLED_TAC_PATH)) {
      const entries = JSON.parse(fs.readFileSync(BUNDLED_TAC_PATH, 'utf8')) as TacTuple[];
      if (Array.isArray(entries)) {
        indexTacEntries(entries);
      }
    }
  } catch {
    // ignore
  }
}

function persistRuntimeMap() {
  try {
    fs.mkdirSync(path.dirname(RUNTIME_MAP_PATH), { recursive: true });
    const obj: Record<string, string> = {};
    for (const [k, v] of filenameToHash) obj[k] = v;
    fs.writeFileSync(RUNTIME_MAP_PATH, JSON.stringify(obj), 'utf8');
  } catch {
    // ignore disk error
  }
}

export async function refreshVisionTacLive(): Promise<number> {
  initVisionResolver();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(TAC_LIVE_URL, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; CivilsAtlas/2.0)',
        Referer: 'https://visionias.in/resources/toppers-answer-copy/',
      },
      signal: ctrl.signal,
    });
    if (!res.ok) return tacByTopper.size;
    const data = (await res.json()) as {
      result?: Array<{
        name?: string;
        year?: string;
        subject_name?: string;
        public_url?: string;
        location?: string;
        download_available?: boolean;
      }>;
    };
    const seen = new Set<string>();
    const compact: TacTuple[] = [];
    for (const r of data.result || []) {
      if (!r.download_available) continue;
      const u = r.public_url || r.location || '';
      const hm = u.match(/^https:\/\/visionias\.in\/_public\/assets\/([0-9a-f]{64})\.pdf$/i);
      if (!hm) continue;
      const h = hm[1].toLowerCase();
      if (seen.has(h)) continue;
      seen.add(h);
      compact.push([String(r.name || '').trim(), String(r.year || '').trim(), String(r.subject_name || '').trim(), h]);
    }
    if (compact.length > 0) {
      indexTacEntries(compact);
      return compact.length;
    }
  } catch {
    // keep bundled catalog
  } finally {
    clearTimeout(timer);
  }
  return tacByTopper.size;
}

export function getPublicAssetUrl(hash: string): string {
  return `https://visionias.in/_public/assets/${hash.toLowerCase()}.pdf`;
}

export function resolveVisionUrlSync(rawUrl: string): string {
  initVisionResolver();
  const fn = extractVisionFilename(rawUrl);
  if (!fn) return rawUrl;
  const hash = filenameToHash.get(fn);
  return hash ? getPublicAssetUrl(hash) : rawUrl;
}

function findCandidates(filename: string, topperName?: string, paper?: string): TacTuple[] {
  initVisionResolver();
  const names = new Set<string>();
  const n1 = normName(topperName || '');
  const n2 = extractTopperFromVisionFilename(filename);
  if (n1) names.add(n1);
  if (n2) names.add(n2);

  const matched: TacTuple[] = [];
  const seenHashes = new Set<string>();

  const pushAll = (items: TacTuple[]) => {
    for (const it of items) {
      if (!seenHashes.has(it[3])) {
        seenHashes.add(it[3]);
        matched.push(it);
      }
    }
  };

  for (const name of names) {
    const exact = tacByTopper.get(name);
    if (exact) pushAll(exact);
  }

  // Soft match: all tokens of filename name appear in a tac topper name (for middle names / initials)
  if (matched.length === 0) {
    for (const name of names) {
      const tokens = name.split(' ').filter((t) => t.length >= 3);
      if (tokens.length < 2) continue;
      for (const [tacKey, items] of tacByTopper) {
        if (tokens.every((tok) => tacKey.includes(tok))) {
          pushAll(items);
        }
      }
    }
  }

  if (paper) {
    const wanted = normSubject(paper);
    matched.sort((a, b) => {
      const am = normSubject(a[2]) === wanted ? 0 : 1;
      const bm = normSubject(b[2]) === wanted ? 0 : 1;
      return am - bm;
    });
  }

  return matched;
}

export function hasVisionCandidate(rawUrl: string, topperName?: string, paper?: string): boolean {
  const fn = extractVisionFilename(rawUrl);
  if (!fn) return false;
  if (filenameToHash.has(fn)) return true;
  const mappedHashes = new Set(filenameToHash.values());
  const cands = findCandidates(fn, topperName, paper);
  return cands.some((c) => !mappedHashes.has(c[3]) && !knownPublicHashes.has(c[3]));
}

async function headResolveHash(hash: string): Promise<string | null> {
  const url = getPublicAssetUrl(hash);
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
      const resp = await fetch(url, {
        method: 'HEAD',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; CivilsAtlas/2.0)',
          Referer: 'https://visionias.in/resources/toppers-answer-copy/',
        },
        signal: ctrl.signal,
      });
      if (resp.ok) {
        const cd = resp.headers.get('content-disposition') || '';
        const m = cd.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i);
        if (m) {
          const fn = decodeURIComponent(m[1] || m[2]).trim().toLowerCase();
          if (fn) {
            filenameToHash.set(fn, hash.toLowerCase());
            checkedHashes.add(hash.toLowerCase());
            return fn;
          }
        }
        return null;
      }
      if (resp.status === 404 || resp.status === 403) {
        checkedHashes.add(hash.toLowerCase());
        return null;
      }
    } catch {
      // retry once on transient proxy/network error
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

export async function resolveVisionUrlLive(
  rawUrl: string,
  topperName?: string,
  paper?: string,
): Promise<string | null> {
  initVisionResolver();
  const fn = extractVisionFilename(rawUrl);
  if (!fn) return null;

  const cached = filenameToHash.get(fn);
  if (cached) return getPublicAssetUrl(cached);

  const existing = inflightResolves.get(fn);
  if (existing) return existing;

  const task = (async () => {
    const candidates = findCandidates(fn, topperName, paper).slice(0, 12);
    if (candidates.length === 0) return null;

    let newlyMapped = false;
    const toProbe = candidates.filter((c) => !checkedHashes.has(c[3]));

    // Probe candidates in small parallel batches of 4
    for (let i = 0; i < toProbe.length; i += 4) {
      const batch = toProbe.slice(i, i + 4);
      await Promise.all(
        batch.map(async (c) => {
          const foundFn = await headResolveHash(c[3]);
          if (foundFn) newlyMapped = true;
        }),
      );
      const hit = filenameToHash.get(fn);
      if (hit) {
        persistRuntimeMap();
        return getPublicAssetUrl(hit);
      }
    }

    if (newlyMapped) {
      persistRuntimeMap();
    }
    const finalHit = filenameToHash.get(fn);
    return finalHit ? getPublicAssetUrl(finalHit) : null;
  })().finally(() => {
    inflightResolves.delete(fn);
  });

  inflightResolves.set(fn, task);
  return task;
}

export function rewriteJsonVisionUrls(jsonText: string): string {
  initVisionResolver();
  return jsonText.replace(
    /https?:\/\/cdn\.visionias\.in\/toppersanswerbooklet\/([^"'\s<>\\/?#]+)/gi,
    (full, rawFn: string) => {
      let fn = rawFn;
      try {
        fn = decodeURIComponent(rawFn);
      } catch {
        // keep raw
      }
      const hash = filenameToHash.get(fn.trim().toLowerCase());
      return hash ? getPublicAssetUrl(hash) : full;
    },
  );
}

export function getVisionResolverStats() {
  initVisionResolver();
  return {
    resolvedFilenames: filenameToHash.size,
    tacToppers: tacByTopper.size,
  };
}
