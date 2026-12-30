import express from 'express';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import { Readable } from 'stream';
import { buildPatchedToppersHtml } from './server/patchedToppers.ts';
import { build404Html, buildLandingHtml, buildReadmeMd } from './server/repoTemplates.ts';
import {
  buildCodeGs,
  buildProductionDeployMd,
  buildProductionDockerignore,
  buildProductionDockerfile,
} from './server/codeGsTemplate.ts';
import {
  buildGithubPagesReadmeMd,
  buildStaticOptionalsHtml,
  buildStaticSociologyHtml,
} from './server/githubPagesTemplates.ts';
import {
  buildCloudflarePdfProxyWorker,
  buildGhPatchReadmeMd,
} from './server/pdfProxyWorkerTemplate.ts';
import {
  extractVisionFilename,
  getVisionResolverStats,
  hasVisionCandidate,
  initVisionResolver,
  refreshVisionTacLive,
  registerKnownPublicHashFromUrl,
  resolveVisionUrlLive,
  resolveVisionUrlSync,
  rewriteJsonVisionUrls,
} from './server/visionResolver.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const CACHE_DIR = path.resolve(process.cwd(), '.cache', 'beprep-data');
const REPO_ASSETS_CACHE = path.resolve(process.cwd(), '.cache', 'beprep-v2-static');

const DATA_SOURCES = [
  'https://bharathbrothers.github.io/BePrep/V2/data/',
  'https://raw.githubusercontent.com/Bharathbrothers/BePrep/main/V2/data/',
];

const STATIC_SOURCES = [
  'https://raw.githubusercontent.com/Bharathbrothers/BePrep/main/V2/',
  'https://bharathbrothers.github.io/BePrep/V2/',
];

const FILE_SPECS = [
  { key: 'copies', name: 'topperscopy-copies.json', label: 'Toppers & Booklets', module: 'Toppers', approxBytes: 1673752 },
  { key: 'syllabus', name: 'topperscopy-syllabus.json', label: 'GS & Essay Syllabus', module: 'Toppers', approxBytes: 34097 },
  { key: 'questions', name: 'topperscopy-questions.json', label: 'Extracted Topper Questions', module: 'Toppers', approxBytes: 12948934 },
  { key: 'essay', name: 'essay-sheet-data.json', label: 'Essay Topper Sheet', module: 'Essay', approxBytes: 239043 },
  { key: 'gs', name: 'gs-data.json', label: 'GS Bank & PYQs', module: 'GS Bank', approxBytes: 4362951 },
  { key: 'optionals', name: 'topperscopy-optionals.json', label: 'Optional Subjects', module: 'Optionals', approxBytes: 3252068 },
  { key: 'optSyllabus', name: 'topperscopy-syllabus-optionals.json', label: 'Optional Syllabi', module: 'Optionals', approxBytes: 93365 },
  { key: 'sociology', name: 'sociology-excel-data.json', label: 'Sociology Optional Index', module: 'Sociology', approxBytes: 5389831 },
] as const;

const STATIC_V2_FILES = ['gs.html', 'essay.html', 'optionals.html', 'sociology.html', 'styles.css', 'app.js'] as const;

const ALLOWED_PDF_HOSTS = new Set([
  'cdn.visionias.in',
  'visionias.in',
  'www.visionias.in',
  'forumias.com',
  'academy.forumias.com',
  'drive.google.com',
  'drive.usercontent.google.com',
  'doc-00-00-docs.googleusercontent.com',
  'next-ias-appsquadz.s3.ap-south-1.amazonaws.com',
  'cdnstatic.nextias.com',
  'next-ias-cf.nextias.com',
  'www.nextias.com',
  'iasparliament.in-maa-1.linodeobjects.com',
  'vajiramias.sgp1.cdn.digitaloceanspaces.com',
  'www.shankariasparliament.com',
  'admin.shubhraviraj.in',
  'sleepyclasses.com',
  'storage.sleepyclasses.com',
  'www.drishtiias.com',
  'www.insightsonindia.com',
  's3-us-west-2.amazonaws.com',
  'www.defactolaw.in',
  'ims4maths.com',
  'vishnuias.com',
  'www.iasgyan.in',
  'iasgyan.sgp1.digitaloceanspaces.com',
  'successclap.in',
  'spmiasacademy.com',
  'assets.zyrosite.com',
  'diasindia.com',
  'd2bps9p1kiy4ka.cloudfront.net',
  'www.lawxpertsmv.com',
]);

function isAllowedPdfHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (ALLOWED_PDF_HOSTS.has(h)) return true;
  if (h.endsWith('.googleusercontent.com')) return true;
  return false;
}

function isLegacyVisionRaw(url: string): boolean {
  return /^https?:\/\/cdn\.visionias\.in\/toppersanswerbooklet\//i.test(url);
}

function isLegacyVision(url: string, topperName?: string, paper?: string): boolean {
  const resolved = resolveVisionUrlSync(url);
  if (!isLegacyVisionRaw(resolved)) return false;
  return !hasVisionCandidate(resolved, topperName, paper);
}

function extractDriveFileId(rawUrl: string): string | null {
  const m =
    rawUrl.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
    rawUrl.match(/drive\.google\.com\/open\?id=([^&#]+)/i) ||
    rawUrl.match(/drive\.google\.com\/uc\?(?:.*&)?id=([^&#]+)/i);
  return m ? decodeURIComponent(m[1]) : null;
}

function driveViewUrl(fileId: string): string {
  return fileId ? `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view` : '';
}

function rebrandStaticText(text: string): string {
  return text
    .replaceAll('BharatPrep Open', 'CivilsAtlas')
    .replaceAll('BharatPrep', 'CivilsAtlas');
}

interface RawCopies {
  generated?: string;
  toppers?: Record<string, { air?: number; year?: number; copies?: Array<[string, string, string, number, number]> }>;
}
interface RawQuestions {
  v?: number;
  u?: string[];
  q?: string[];
  r?: Array<[number, number, number]>;
}
interface RawSyllabus {
  papers?: Record<string, { name?: string; nodes?: Array<{ id: string; t: string; kw?: string[] }> }>;
}
interface RawGsData {
  f?: Array<[string, string, string?, string?]>;
  s?: string[];
  q?: Array<[number, string, string, string, number, number, number, number, ...unknown[]]>;
  t?: Array<[number, string, string, string]>;
  y?: Array<[number, number, string, string]>;
}
interface RawEssayData {
  generated?: string;
  notebookLmUrl?: string;
  essays?: Array<{ fn?: string; t?: string; hwId?: string; tyId?: string; q?: string; sim?: Array<[string, number]> }>;
  pyqs?: Array<{ q?: string; y?: number; cats?: Array<[string, number]> }>;
}
interface RawOptionalsData {
  generated?: string;
  entries?: Array<{
    t?: string;
    s?: string;
    u?: string;
    a?: number;
    y?: number;
    src?: string;
    n?: string;
    q?: Array<[number, string, ...unknown[]]>;
  }>;
}
interface RawOptSyllabusData {
  papers?: Record<
    string,
    {
      nodes?: Array<{
        id: string;
        g?: string;
        t: string;
        kw?: string[];
      }>;
    }
  >;
}
interface RawSociologyData {
  generated?: string;
  files?: Array<[string, string]>;
  questions?: Array<[number, number, string, string, string?, string?, string?]>;
  pageIndex?: Array<unknown>;
}

interface IndexedMeta {
  topper: string;
  air: number;
  year: number;
  paper: string;
  source: string;
}

interface IndexedRow extends IndexedMeta {
  url: string;
  page: number;
  text: string;
  qLower: string;
  searchLower: string;
  isLegacyVision: boolean;
  isDrive: boolean;
}

interface IndexedGroup {
  key: string;
  text: string;
  textLower: string;
  papers: string[];
  items: Array<IndexedMeta & { url: string; page: number; isLegacyVision: boolean; isDrive: boolean }>;
  toppersLower: string;
}

interface IndexedTopper {
  name: string;
  air: number;
  year: number;
  searchLower: string;
  copies: Array<{
    paper: string;
    source: string;
    url: string;
    questionCount: number;
    linkOnly: boolean;
    isLegacyVision: boolean;
    isDrive: boolean;
  }>;
}

interface IndexedGsQuestion {
  id: number;
  fileName: string;
  url: string;
  qNum: string;
  question: string;
  excerpt: string;
  paper: string;
  subject: string;
  page: number;
  isDrive: boolean;
  isLegacyVision: boolean;
  searchLower: string;
}

interface IndexedGsPyq {
  year: number;
  marks: string;
  question: string;
  topic: string;
  paper: string;
  searchLower: string;
}

interface IndexedEssayData {
  generated: string;
  notebookLmUrl: string;
  essays: Array<{
    id: number;
    fn: string;
    title: string;
    hwUrl: string;
    tyUrl: string;
    question: string;
    similar: Array<[string, number]>;
  }>;
  pyqs: Array<{
    question: string;
    year: number;
    categories: Array<[string, number]>;
  }>;
}

interface IndexedOptional {
  topper: string;
  subject: string;
  url: string;
  air: number;
  year: number;
  source: string;
  note: string;
  isDrive: boolean;
  isLegacyVision: boolean;
  questions: Array<{ page: number; text: string }>;
  themes: string[];
  subThemes: string[];
  searchLower: string;
}

interface IndexedOptionalQuestion {
  id: string;
  topper: string;
  subject: string;
  url: string;
  air: number;
  year: number;
  source: string;
  page: number;
  text: string;
  paper: string;
  subTheme: string;
  topic: string;
  nodeId: string;
  isDrive: boolean;
  isLegacyVision: boolean;
  searchLower: string;
}

interface IndexedOptionalSyllabusNode {
  id: string;
  paper: string;
  subTheme: string;
  title: string;
  topics: string[];
  count: number;
}

interface IndexedSocQuestion {
  fileIdx: number;
  fileName: string;
  url: string;
  page: number;
  question: string;
  excerpt: string;
  topic: string;
  paper: string;
  theme: string;
  subTheme: string;
  subTopic: string;
  thinkers: string[];
  searchLower: string;
}

interface FileStatus {
  name: string;
  label: string;
  module: string;
  status: 'pending' | 'downloading' | 'cached' | 'parsing' | 'ready' | 'error';
  receivedBytes: number;
  totalBytes: number;
  percent: number | null;
  source?: string;
  error?: string;
}

const archive = {
  phase: 'idle' as 'idle' | 'downloading' | 'indexing' | 'ready' | 'error',
  message: 'Preparing CivilsAtlas archive…',
  startedAt: Date.now(),
  indexedRows: 0,
  totalRows: 0,
  error: undefined as string | undefined,
  files: FILE_SPECS.map((s) => ({
    name: s.name,
    label: s.label,
    module: s.module,
    status: 'pending' as FileStatus['status'],
    receivedBytes: 0,
    totalBytes: s.approxBytes,
    percent: 0,
  })) as FileStatus[],
  modulesReady: {
    toppers: false,
    gs: false,
    essay: false,
    optionals: false,
    sociology: false,
    prelims: false,
  },
  generated: '',
  // Toppers
  groups: [] as IndexedGroup[],
  allRows: [] as IndexedRow[],
  toppersList: [] as IndexedTopper[],
  urlMeta: new Map<string, IndexedMeta>(),
  bookletQuestions: new Map<string, Array<{ page: number; text: string }>>(),
  syllabusNodes: [] as Array<{ id: string; paper: string; label: string; title: string; kw: string[] }>,
  papers: [] as string[],
  years: [] as number[],
  hosts: [] as Array<{ host: string; uniqueUrls: number; questionRows: number; category: 'pdf-proxy' | 'drive' | 'legacy-403' | 'other'; note: string }>,
  // GS Bank
  gsQuestions: [] as IndexedGsQuestion[],
  gsPyqs: [] as IndexedGsPyq[],
  gsSubjects: [] as string[],
  gsPapers: [] as string[],
  gsYears: [] as number[],
  gsFileCount: 0,
  // Essay
  essayData: null as IndexedEssayData | null,
  // Optionals
  optionalBooklets: [] as IndexedOptional[],
  optionalQuestions: [] as IndexedOptionalQuestion[],
  optionalSubjects: [] as Array<{ name: string; count: number; questionCount: number }>,
  optionalYears: [] as number[],
  optionalTaxonomy: {} as Record<string, IndexedOptionalSyllabusNode[]>,
  // Sociology
  socFiles: [] as Array<{ idx: number; name: string; fileId: string; url: string }>,
  socQuestions: [] as IndexedSocQuestion[],
  socPageIndexCount: 0,
  socPapers: [] as Array<{ name: string; count: number }>,
  socThemes: [] as Array<{ paper: string; name: string; count: number }>,
  socThinkers: [] as Array<{ name: string; count: number }>,
  socTaxonomy: {} as Record<
    string,
    Array<{
      theme: string;
      count: number;
      subThemes: Array<{
        subTheme: string;
        count: number;
        topics: Array<{ topic: string; count: number }>;
      }>;
    }>
  >,
  // Stats
  stats: {
    questions: 0,
    groups: 0,
    toppers: 0,
    copies: 0,
    driveUrls: 0,
    legacyVisionUrls: 0,
    directPdfUrls: 0,
    uniqueUrls: 0,
    gsQuestions: 0,
    gsPyqs: 0,
    essays: 0,
    essayPyqs: 0,
    optionalBooklets: 0,
    optionalSubjects: 0,
    sociologyQuestions: 0,
    sociologyFiles: 0,
  },
  loadPromise: null as Promise<void> | null,
};

function computeOverallPercent(): number {
  if (archive.phase === 'ready') return 100;
  const totalBytes = archive.files.reduce((sum, f) => sum + Math.max(f.totalBytes, f.receivedBytes, 1), 0);
  const doneBytes = archive.files.reduce(
    (sum, f) => sum + (f.status === 'ready' ? Math.max(f.totalBytes, f.receivedBytes) : f.receivedBytes),
    0,
  );
  const downloadPart = totalBytes > 0 ? Math.min(1, doneBytes / totalBytes) * 85 : 0;
  const indexPart =
    archive.phase === 'indexing' && archive.totalRows > 0
      ? Math.min(1, archive.indexedRows / archive.totalRows) * 15
      : 0;
  return Math.round(Math.min(99, downloadPart + indexPart));
}

async function fetchTextWithFallback(relPath: string, cacheFile: string, forceRefresh = false): Promise<string> {
  fs.mkdirSync(REPO_ASSETS_CACHE, { recursive: true });
  const target = path.join(REPO_ASSETS_CACHE, cacheFile);
  if (!forceRefresh && fs.existsSync(target) && fs.statSync(target).size > 20) {
    return fs.promises.readFile(target, 'utf8');
  }
  let lastErr: unknown = null;
  for (const base of STATIC_SOURCES) {
    try {
      const res = await fetch(base + relPath);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      await fs.promises.mkdir(path.dirname(target), { recursive: true });
      await fs.promises.writeFile(target, text, 'utf8');
      return text;
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`Failed to fetch ${relPath}: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`);
}

async function fetchJsonFile(
  spec: (typeof FILE_SPECS)[number],
  fileState: FileStatus,
  forceRefresh: boolean,
): Promise<unknown> {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const cachePath = path.join(CACHE_DIR, spec.name);

  if (!forceRefresh && fs.existsSync(cachePath)) {
    const stat = fs.statSync(cachePath);
    if (stat.size > 100) {
      fileState.status = 'cached';
      fileState.receivedBytes = stat.size;
      fileState.totalBytes = stat.size;
      fileState.percent = 100;
      fileState.source = 'local-cache';
      const raw = await fs.promises.readFile(cachePath, 'utf8');
      fileState.status = 'parsing';
      const parsed = JSON.parse(raw);
      fileState.status = 'ready';
      return parsed;
    }
  }

  let lastErr: unknown = null;
  fileState.status = 'downloading';
  fileState.receivedBytes = 0;
  fileState.totalBytes = spec.approxBytes;
  fileState.percent = 0;
  fileState.error = undefined;

  for (const base of DATA_SOURCES) {
    const url = base + spec.name;
    fileState.source = new URL(base).hostname;
    try {
      const ctrl = new AbortController();
      const timeout = setTimeout(() => ctrl.abort(), 90000);
      try {
        const res = await fetch(url, { signal: ctrl.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const enc = res.headers.get('content-encoding') || '';
        const cl = Number(res.headers.get('content-length')) || 0;
        const denom = !enc && cl > 0 ? cl : spec.approxBytes;
        fileState.totalBytes = denom;

        if (!res.body) {
          const text = await res.text();
          fileState.receivedBytes = Buffer.byteLength(text, 'utf8');
          fileState.totalBytes = fileState.receivedBytes;
          fileState.percent = 100;
          fileState.status = 'parsing';
          const parsed = JSON.parse(text);
          await fs.promises.writeFile(cachePath, text, 'utf8');
          fileState.status = 'ready';
          return parsed;
        }

        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.byteLength;
          fileState.receivedBytes = received;
          fileState.percent = Math.min(99, Math.round((received / Math.max(denom, received)) * 100));
        }
        const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
        fileState.receivedBytes = merged.byteLength;
        fileState.totalBytes = merged.byteLength;
        fileState.percent = 100;
        fileState.status = 'parsing';
        const text = merged.toString('utf8');
        const parsed = JSON.parse(text);
        await fs.promises.writeFile(cachePath, text, 'utf8');
        fileState.status = 'ready';
        return parsed;
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      lastErr = err;
    }
  }

  fileState.status = 'error';
  fileState.error = lastErr instanceof Error ? lastErr.message : String(lastErr);
  throw new Error(`Could not fetch ${spec.name}: ${fileState.error}`);
}

function indexGsData(raw: RawGsData) {
  const files = raw.f || [];
  const topics = raw.t || [];
  const qList = raw.q || [];
  const yList = raw.y || [];
  const paperNames: Record<number, string> = { 1: 'GS1', 2: 'GS2', 3: 'GS3', 4: 'GS4' };
  const subjectsSet = new Set<string>();
  const papersSet = new Set<string>();
  const yearsSet = new Set<number>();

  const gsQuestions: IndexedGsQuestion[] = [];
  for (let i = 0; i < qList.length; i++) {
    const r = qList[i];
    const fObj = files[r[0]] || ['', ''];
    const tObj = topics[r[7]] || [r[6] || 0, '', '', ''];
    const paper = paperNames[r[6]] || paperNames[tObj[0]] || 'GS';
    const subject = String(tObj[1] || '').trim();
    if (subject) subjectsSet.add(subject);
    if (paper) papersSet.add(paper);
    const rawUrl = String(fObj[1] || '');
    const url = resolveVisionUrlSync(rawUrl);
    const question = String(r[2] || '').trim();
    const excerpt = String(r[3] || '').trim();
    const page = Number(r[4]) || 1;
    gsQuestions.push({
      id: i,
      fileName: String(fObj[0] || 'Booklet'),
      url,
      qNum: String(r[1] || ''),
      question,
      excerpt,
      paper,
      subject,
      page,
      isDrive: Boolean(extractDriveFileId(url)),
      isLegacyVision: isLegacyVision(url, undefined, paper),
      searchLower: `${question} ${excerpt} ${subject} ${paper} ${fObj[0] || ''}`.toLowerCase(),
    });
    if (url && question) {
      let list = archive.bookletQuestions.get(url);
      if (!list) {
        list = [];
        archive.bookletQuestions.set(url, list);
      }
      if (!list.some((x) => x.page === page && x.text === question)) {
        list.push({ page, text: question });
      }
    }
  }

  const gsPyqs: IndexedGsPyq[] = yList.map((r) => {
    const tObj = topics[r[0]] || [0, '', '', ''];
    const year = Number(r[1]) || 0;
    if (year) yearsSet.add(year);
    const paper = paperNames[tObj[0]] || 'GS';
    const topic = String(tObj[1] || '').trim();
    const question = String(r[3] || '').trim();
    return {
      year,
      marks: String(r[2] || ''),
      question,
      topic,
      paper,
      searchLower: `${question} ${topic} ${paper} ${year}`.toLowerCase(),
    };
  });
  gsPyqs.sort((a, b) => b.year - a.year);

  archive.gsQuestions = gsQuestions;
  archive.gsPyqs = gsPyqs;
  archive.gsFileCount = files.length;
  archive.gsSubjects = [...subjectsSet].sort();
  archive.gsPapers = ['GS1', 'GS2', 'GS3', 'GS4'].filter((p) => papersSet.has(p));
  archive.gsYears = [...yearsSet].sort((a, b) => b - a);
  archive.stats.gsQuestions = gsQuestions.length;
  archive.stats.gsPyqs = gsPyqs.length;
  archive.modulesReady.gs = true;
}

function indexEssayData(raw: RawEssayData) {
  const essays = (raw.essays || []).map((e, idx) => ({
    id: idx,
    fn: e.fn || `Essay-${idx + 1}.pdf`,
    title: e.t || `Booklet ${idx + 1}`,
    hwUrl: e.hwId ? driveViewUrl(e.hwId) : '',
    tyUrl: e.tyId ? driveViewUrl(e.tyId) : '',
    question: e.q || '',
    similar: e.sim || [],
  }));
  const pyqs = (raw.pyqs || []).map((p) => ({
    question: p.q || '',
    year: Number(p.y) || 0,
    categories: p.cats || [],
  }));
  pyqs.sort((a, b) => b.year - a.year);
  archive.essayData = {
    generated: raw.generated || '',
    notebookLmUrl: raw.notebookLmUrl || '',
    essays,
    pyqs,
  };
  archive.stats.essays = essays.length;
  archive.stats.essayPyqs = pyqs.length;
  archive.modulesReady.essay = true;
}

function splitSyllabusTitle(rawTitle: string): { subTheme: string; topics: string[] } {
  const cleaned = String(rawTitle || '').trim();
  if (!cleaned) return { subTheme: 'General', topics: [] };
  const parts = cleaned.split(/\s*[—–]\s*/);
  const subTheme = parts[0].trim() || cleaned;
  const tail = parts.slice(1).join(' — ').trim();
  const topics = tail
    ? tail
        .split(/\s*[,;]\s*/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 3 && s.length <= 72)
        .slice(0, 14)
    : [];
  return { subTheme, topics };
}

function indexOptionalsData(raw: RawOptionalsData, optSylRaw?: RawOptSyllabusData | null) {
  const entries = raw.entries || [];
  const subjCounts = new Map<string, number>();
  const subjQCounts = new Map<string, number>();
  const yearsSet = new Set<number>();

  // Prepare syllabus matchers per subject
  type MatcherNode = {
    id: string;
    paper: string;
    subTheme: string;
    title: string;
    topics: string[];
    kwLower: string[];
    count: number;
  };
  const syllabusBySubj = new Map<string, MatcherNode[]>();
  const nodeById = new Map<string, MatcherNode>();

  for (const [subj, obj] of Object.entries(optSylRaw?.papers || {})) {
    const nodes: MatcherNode[] = (obj.nodes || []).map((n) => {
      const { subTheme, topics } = splitSyllabusTitle(n.t);
      const mNode: MatcherNode = {
        id: n.id,
        paper: String(n.g || 'General').trim() || 'General',
        subTheme,
        title: n.t,
        topics,
        kwLower: (n.kw || []).map((k) => String(k).toLowerCase().trim()).filter((k) => k.length >= 3),
        count: 0,
      };
      nodeById.set(n.id, mNode);
      return mNode;
    });
    if (nodes.length) syllabusBySubj.set(subj, nodes);
  }

  const allQuestions: IndexedOptionalQuestion[] = [];

  const list: IndexedOptional[] = entries.map((e, entryIdx) => {
    const subject = e.s || 'Other';
    const year = Number(e.y) || 0;
    const url = resolveVisionUrlSync(e.u || '');
    const isDrive = Boolean(extractDriveFileId(url));
    const legacy = isLegacyVision(url, e.t, subject);
    subjCounts.set(subject, (subjCounts.get(subject) || 0) + 1);
    if (year) yearsSet.add(year);

    const qs = (e.q || []).map((q) => ({ page: Number(q[0]) || 1, text: String(q[1] || '') })).filter((q) => q.text);
    if (url && qs.length) {
      let existing = archive.bookletQuestions.get(url);
      if (!existing) {
        existing = [];
        archive.bookletQuestions.set(url, existing);
      }
      if (existing.length === 0) {
        existing.push(...qs);
      }
    }

    const matchers = syllabusBySubj.get(subject) || [];
    const bookletThemes = new Set<string>();
    const bookletSubThemes = new Set<string>();

    qs.forEach((qItem, qi) => {
      const ql = qItem.text.toLowerCase();
      let bestNode: MatcherNode | null = null;
      let bestScore = 0;
      let matchedTopic = '';

      for (const node of matchers) {
        let score = 0;
        let firstKw = '';
        for (const kw of node.kwLower) {
          if (ql.includes(kw)) {
            score += kw.length >= 8 ? 3 : kw.length >= 5 ? 2 : 1;
            if (!firstKw || kw.length > firstKw.length) firstKw = kw;
          }
        }
        if (score > bestScore) {
          bestScore = score;
          bestNode = node;
          // Prefer matching a readable clause from node.topics
          const topicHit = node.topics.find((tp) => {
            const tl = tp.toLowerCase();
            return ql.includes(tl) || (firstKw && tl.includes(firstKw));
          });
          matchedTopic = topicHit || firstKw || node.subTheme;
        }
      }

      const paper = bestNode ? bestNode.paper : 'General';
      const subTheme = bestNode ? bestNode.subTheme : 'Uncategorized';
      const topic = bestNode
        ? matchedTopic
          ? matchedTopic.charAt(0).toUpperCase() + matchedTopic.slice(1)
          : bestNode.subTheme
        : '';
      const nodeId = bestNode ? bestNode.id : '';

      if (bestNode) {
        bestNode.count++;
        bookletThemes.add(paper);
        bookletSubThemes.add(subTheme);
      }

      subjQCounts.set(subject, (subjQCounts.get(subject) || 0) + 1);

      allQuestions.push({
        id: `optq:${entryIdx}:${qi}:${qItem.page}`,
        topper: e.t || 'Unknown',
        subject,
        url,
        air: Number(e.a) || 0,
        year,
        source: e.src || '',
        page: qItem.page,
        text: qItem.text,
        paper,
        subTheme,
        topic,
        nodeId,
        isDrive,
        isLegacyVision: legacy,
        searchLower: `${qItem.text} ${e.t || ''} ${subject} ${paper} ${subTheme} ${topic} ${e.src || ''} ${year} air ${e.a || ''}`.toLowerCase(),
      });
    });

    return {
      topper: e.t || 'Unknown',
      subject,
      url,
      air: Number(e.a) || 0,
      year,
      source: e.src || '',
      note: e.n || '',
      isDrive,
      isLegacyVision: legacy,
      questions: qs,
      themes: [...bookletThemes],
      subThemes: [...bookletSubThemes],
      searchLower: `${e.t || ''} ${subject} ${e.src || ''} ${e.n || ''} ${year} air ${e.a || ''} ${[...bookletSubThemes].join(' ')} ${qs.map((x) => x.text).join(' ')}`.toLowerCase(),
    };
  });

  list.sort((a, b) => (b.year - a.year) || ((a.air || 9999) - (b.air || 9999)));
  allQuestions.sort((a, b) => (b.year - a.year) || ((a.air || 9999) - (b.air || 9999)));

  const taxonomy: Record<string, IndexedOptionalSyllabusNode[]> = {};
  for (const [subj, nodes] of syllabusBySubj) {
    taxonomy[subj] = nodes
      .map((n) => ({
        id: n.id,
        paper: n.paper,
        subTheme: n.subTheme,
        title: n.title,
        topics: n.topics,
        count: n.count,
      }))
      .sort((a, b) => a.paper.localeCompare(b.paper) || b.count - a.count || a.subTheme.localeCompare(b.subTheme));
  }

  archive.optionalBooklets = list;
  archive.optionalQuestions = allQuestions;
  archive.optionalTaxonomy = taxonomy;
  archive.optionalSubjects = [...subjCounts.entries()]
    .map(([name, count]) => ({ name, count, questionCount: subjQCounts.get(name) || 0 }))
    .sort((a, b) => b.count - a.count);
  archive.optionalYears = [...yearsSet].sort((a, b) => b - a);
  archive.stats.optionalBooklets = list.length;
  archive.stats.optionalSubjects = archive.optionalSubjects.length;
  archive.modulesReady.optionals = true;
}

function parseSociologyHierarchy(raw: string): { paper: string; theme: string; subTheme: string; subTopic: string } {
  const cleaned = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    return { paper: 'General', theme: 'General', subTheme: 'General', subTopic: '' };
  }

  const m = cleaned.match(/^Paper\s*[–—-]*\s*(I{1,2}|1|2)\s*[:\-–—]\s*(.+)$/i);
  const paper = m
    ? `Paper ${m[1].toUpperCase() === 'II' || m[1] === '2' ? 'II' : 'I'}`
    : /\bpaper\s*[–—-]?\s*ii\b/i.test(cleaned)
      ? 'Paper II'
      : /\bpaper\s*[–—-]?\s*i\b/i.test(cleaned)
        ? 'Paper I'
        : 'General';

  const body = (m ? m[2] : cleaned).trim();

  // Split around numbered sub-unit like " - 4.2. Emile Durkheim – ..."
  const numberedSplit = body.match(/^(.+?)\s*[-–—]\s*(\d+\.\d+\.?\s*.+)$/);
  let rawTheme = '';
  let rawSub = '';
  if (numberedSplit) {
    rawTheme = numberedSplit[1].trim();
    rawSub = numberedSplit[2].trim();
  } else {
    const parts = body.split(/\s+[-–—]\s+/);
    rawTheme = parts[0].trim();
    rawSub = parts.slice(1).join(' – ').trim();
  }

  // Normalize duplicate theme spellings (case/dash differences)
  const theme = rawTheme
    .replace(/^\d+\.\s*/, '')
    .replace(/\s*[–—-]\s*The Discipline$/i, ' – The Discipline')
    .replace(/\s+/g, ' ')
    .trim() || 'General';

  // Split subTheme into concise subTheme + optional subTopic after en/em-dash
  let subTheme = rawSub || theme;
  let subTopic = '';
  const subParts = rawSub.split(/\s*[–—]\s+/);
  if (subParts.length >= 2) {
    subTheme = subParts[0].trim();
    subTopic = subParts.slice(1).join(' – ').trim();
    if (subTopic.length > 96) {
      subTopic = `${subTopic.slice(0, 93).trim()}…`;
    }
  } else if (subTheme.length > 88) {
    subTopic = subTheme;
    subTheme = `${subTheme.slice(0, 84).trim()}…`;
  }

  // Normalize casing of well-known themes so Paper I & II don't fragment
  const canonicalTheme =
    theme.toLowerCase() === 'sociology'
      ? 'Sociology – The Discipline'
      : theme.toLowerCase() === 'fundamentals of sociology'
        ? 'Fundamentals of Sociology'
        : theme;

  return {
    paper,
    theme: canonicalTheme,
    subTheme: subTheme || canonicalTheme,
    subTopic,
  };
}

function extractThinkers(rawTags: string): string[] {
  const s = String(rawTags || '');
  if (!s) return [];
  const out = new Set<string>();
  const rx = /Thinker\s*:\s*([^},;\n]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = rx.exec(s)) !== null) {
    const clean = match[1]
      .replace(/\bConcept\b.*$/i, '')
      .replace(/\bBook\b.*$/i, '')
      .replace(/[{}[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (clean.length >= 3 && clean.length <= 40 && !/^(the|and|or)$/i.test(clean)) {
      out.add(clean);
    }
  }
  return [...out].slice(0, 8);
}

function indexSociologyData(raw: RawSociologyData) {
  const files = (raw.files || []).map((f, idx) => ({
    idx,
    name: String(f[0] || `Sociology-${idx + 1}.pdf`),
    fileId: String(f[1] || ''),
    url: f[1] ? driveViewUrl(String(f[1])) : '',
  }));

  const paperCounts = new Map<string, number>();
  const themeCounts = new Map<string, { paper: string; name: string; count: number }>();
  const thinkerCounts = new Map<string, number>();
  const taxMap = new Map<string, Map<string, { count: number; subs: Map<string, { count: number; topics: Map<string, number> }> }>>();

  const qList: IndexedSocQuestion[] = (raw.questions || []).map((r) => {
    const fObj = files[r[0]] || { name: 'Sociology Booklet', url: '' };
    const page = Number(r[1]) || 1;
    const question = String(r[2] || '').trim();
    const excerpt = String(r[3] || '').trim();
    const rawTags = String(r[4] || '').trim();
    const topicRaw = String(r[6] || '').trim();
    const { paper, theme, subTheme, subTopic } = parseSociologyHierarchy(topicRaw);
    const thinkers = extractThinkers(rawTags);

    paperCounts.set(paper, (paperCounts.get(paper) || 0) + 1);
    const themeKey = `${paper}|${theme.toLowerCase()}`;
    const existingTheme = themeCounts.get(themeKey);
    if (existingTheme) existingTheme.count++;
    else themeCounts.set(themeKey, { paper, name: theme, count: 1 });

    for (const th of thinkers) {
      thinkerCounts.set(th, (thinkerCounts.get(th) || 0) + 1);
    }

    // Build cascading taxonomy Paper -> Theme -> Sub-theme -> Topic
    let pThemes = taxMap.get(paper);
    if (!pThemes) {
      pThemes = new Map();
      taxMap.set(paper, pThemes);
    }
    let tEntry = pThemes.get(theme);
    if (!tEntry) {
      tEntry = { count: 0, subs: new Map() };
      pThemes.set(theme, tEntry);
    }
    tEntry.count++;
    let sEntry = tEntry.subs.get(subTheme);
    if (!sEntry) {
      sEntry = { count: 0, topics: new Map() };
      tEntry.subs.set(subTheme, sEntry);
    }
    sEntry.count++;
    if (subTopic) {
      sEntry.topics.set(subTopic, (sEntry.topics.get(subTopic) || 0) + 1);
    }

    if (fObj.url && question) {
      let existing = archive.bookletQuestions.get(fObj.url);
      if (!existing) {
        existing = [];
        archive.bookletQuestions.set(fObj.url, existing);
      }
      if (!existing.some((x) => x.page === page && x.text === question)) {
        existing.push({ page, text: question });
      }
    }
    return {
      fileIdx: r[0],
      fileName: fObj.name,
      url: fObj.url,
      page,
      question,
      excerpt,
      topic: topicRaw || rawTags,
      paper,
      theme,
      subTheme,
      subTopic,
      thinkers,
      searchLower: `${question} ${excerpt} ${topicRaw} ${rawTags} ${paper} ${theme} ${subTheme} ${subTopic} ${fObj.name}`.toLowerCase(),
    };
  });

  const taxonomy: typeof archive.socTaxonomy = {};
  for (const [paper, pThemes] of taxMap) {
    taxonomy[paper] = [...pThemes.entries()]
      .map(([theme, tVal]) => ({
        theme,
        count: tVal.count,
        subThemes: [...tVal.subs.entries()]
          .map(([subTheme, sVal]) => ({
            subTheme,
            count: sVal.count,
            topics: [...sVal.topics.entries()]
              .map(([topic, count]) => ({ topic, count }))
              .sort((a, b) => b.count - a.count)
              .slice(0, 24),
          }))
          .sort((a, b) => b.count - a.count),
      }))
      .sort((a, b) => b.count - a.count);
  }

  archive.socFiles = files;
  archive.socQuestions = qList;
  archive.socPageIndexCount = (raw.pageIndex || []).length;
  archive.socPapers = [...paperCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));
  archive.socThemes = [...themeCounts.values()].sort((a, b) => a.paper.localeCompare(b.paper) || b.count - a.count);
  archive.socThinkers = [...thinkerCounts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 120);
  archive.socTaxonomy = taxonomy;
  archive.stats.sociologyQuestions = qList.length;
  archive.stats.sociologyFiles = files.length;
  archive.modulesReady.sociology = true;
}

async function loadArchive(forceRefresh = false): Promise<void> {
  if (archive.loadPromise && !forceRefresh) return archive.loadPromise;
  const runner = (async () => {
    archive.startedAt = Date.now();
    archive.phase = 'downloading';
    archive.message = 'Downloading all CivilsAtlas V2 datasets in parallel…';
    archive.error = undefined;
    archive.indexedRows = 0;
    archive.totalRows = 0;
    if (forceRefresh) {
      archive.modulesReady = { toppers: false, gs: false, essay: false, optionals: false, sociology: false, prelims: false };
    }

    try {
      initVisionResolver();
      if (forceRefresh) {
        void refreshVisionTacLive();
      }
      // Warm up prelims HTML in parallel (non-fatal)
      fetchTextWithFallback('prelims/index.html', 'prelims-index.html', forceRefresh)
        .then(() => {
          archive.modulesReady.prelims = true;
        })
        .catch(() => {
          // ignore
        });

      const [copiesRaw, syllabusRaw, questionsRaw, essayRaw, gsRaw, optRaw, optSylRaw, socRaw] = (await Promise.all([
        fetchJsonFile(FILE_SPECS[0], archive.files[0], forceRefresh),
        fetchJsonFile(FILE_SPECS[1], archive.files[1], forceRefresh).catch(() => ({})),
        fetchJsonFile(FILE_SPECS[2], archive.files[2], forceRefresh),
        fetchJsonFile(FILE_SPECS[3], archive.files[3], forceRefresh).then((d) => {
          indexEssayData(d as RawEssayData);
          return d;
        }).catch(() => null),
        fetchJsonFile(FILE_SPECS[4], archive.files[4], forceRefresh).then((d) => {
          indexGsData(d as RawGsData);
          return d;
        }).catch(() => null),
        fetchJsonFile(FILE_SPECS[5], archive.files[5], forceRefresh).catch(() => null),
        fetchJsonFile(FILE_SPECS[6], archive.files[6], forceRefresh).catch(() => null),
        fetchJsonFile(FILE_SPECS[7], archive.files[7], forceRefresh).then((d) => {
          indexSociologyData(d as RawSociologyData);
          return d;
        }).catch(() => null),
      ])) as [RawCopies, RawSyllabus, RawQuestions, unknown, unknown, RawOptionalsData | null, RawOptSyllabusData | null, unknown];

      if (optRaw) {
        indexOptionalsData(optRaw, optSylRaw);
      }

      void essayRaw;
      void gsRaw;
      void socRaw;

      archive.phase = 'indexing';
      archive.message = 'Indexing 117,000+ topper questions & syllabus topics…';

      const urlMeta = new Map<string, IndexedMeta>();
      const toppersList: IndexedTopper[] = [];
      const papersSet = new Set<string>();
      const yearsSet = new Set<number>();
      let totalCopies = 0;

      // Register all already-working VisionIAS _public/assets hashes first so
      // hasVisionCandidate never falsely flags unavailable booklets.
      for (const info of Object.values(copiesRaw.toppers || {})) {
        for (const c of info.copies || []) {
          if (c[2]) registerKnownPublicHashFromUrl(c[2]);
        }
      }
      for (const item of archive.optionalBooklets) {
        item.isLegacyVision = isLegacyVision(item.url, item.topper, item.subject);
      }

      for (const [name, info] of Object.entries(copiesRaw.toppers || {})) {
        const rawList = info.copies || [];
        totalCopies += rawList.length;
        if (info.year) yearsSet.add(info.year);
        const mapped = rawList.map((c) => {
          const paper = c[0] || '';
          const source = c[1] || '';
          const rawUrl = c[2] || '';
          const url = resolveVisionUrlSync(rawUrl);
          if (paper) papersSet.add(paper);
          if (url && !urlMeta.has(url)) {
            urlMeta.set(url, { topper: name, air: info.air || 0, year: info.year || 0, paper, source });
          }
          if (rawUrl && rawUrl !== url && !urlMeta.has(rawUrl)) {
            urlMeta.set(rawUrl, { topper: name, air: info.air || 0, year: info.year || 0, paper, source });
          }
          return {
            paper,
            source,
            url,
            questionCount: Number(c[3]) || 0,
            linkOnly: Boolean(c[4]),
            isLegacyVision: isLegacyVision(url, name, paper),
            isDrive: Boolean(extractDriveFileId(url)),
          };
        });
        toppersList.push({
          name,
          air: info.air || 0,
          year: info.year || 0,
          searchLower: `${name} air ${info.air || ''} ${info.year || ''} ${mapped.map((m) => `${m.paper} ${m.source}`).join(' ')}`.toLowerCase(),
          copies: mapped,
        });
      }
      toppersList.sort((a, b) => (b.year - a.year) || ((a.air || 9999) - (b.air || 9999)) || a.name.localeCompare(b.name));

      const syllabusNodes: typeof archive.syllabusNodes = [];
      for (const [pKey, pObj] of Object.entries(syllabusRaw.papers || {})) {
        for (const n of pObj.nodes || []) {
          syllabusNodes.push({
            id: n.id,
            paper: pKey,
            title: n.t,
            label: `${pKey} · ${n.t}`,
            kw: (n.kw || []).map((k) => k.toLowerCase()).filter(Boolean),
          });
        }
      }

      const urls = questionsRaw.u || [];
      const qs = questionsRaw.q || [];
      const rows = questionsRaw.r || [];
      archive.totalRows = rows.length;

      const gMap = new Map<string, { key: string; text: string; textLower: string; papers: Set<string>; items: IndexedGroup['items']; toppers: Set<string> }>();
      const allRows: IndexedRow[] = [];
      const hostRows = new Map<string, number>();

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rawUrl = urls[r[0]];
        const url = rawUrl ? resolveVisionUrlSync(rawUrl) : '';
        const text = qs[r[2]];
        if (url && text) {
          const page = Number(r[1]) || 1;
          const meta = urlMeta.get(url) || urlMeta.get(rawUrl) || { topper: 'Unknown', air: 0, year: 0, paper: '', source: '' };
          const qLower = text.toLowerCase();
          const legacy = isLegacyVision(url, meta.topper, meta.paper);
          const drive = Boolean(extractDriveFileId(url));

          allRows.push({
            url,
            page,
            text,
            qLower,
            searchLower: `${qLower} ${meta.topper.toLowerCase()} ${meta.source.toLowerCase()} ${meta.paper.toLowerCase()} air ${meta.air || ''}`,
            isLegacyVision: legacy,
            isDrive: drive,
            ...meta,
          });

          let bList = archive.bookletQuestions.get(url);
          if (!bList) {
            bList = [];
            archive.bookletQuestions.set(url, bList);
          }
          bList.push({ page, text });

          try {
            const h = new URL(url).hostname.toLowerCase();
            hostRows.set(h, (hostRows.get(h) || 0) + 1);
          } catch {
            // ignore
          }

          const norm = qLower.replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 120);
          if (norm) {
            let g = gMap.get(norm);
            if (!g) {
              g = { key: norm, text, textLower: qLower, papers: new Set(), items: [], toppers: new Set() };
              gMap.set(norm, g);
            }
            if (meta.paper) g.papers.add(meta.paper);
            g.toppers.add(meta.topper.toLowerCase());
            g.items.push({ url, page, isLegacyVision: legacy, isDrive: drive, ...meta });
          }
        }
        if (i > 0 && i % 25000 === 0) {
          archive.indexedRows = i;
          archive.message = `Indexing ${i.toLocaleString()} / ${rows.length.toLocaleString()} extracted questions…`;
          await new Promise((r) => setImmediate(r));
        }
      }

      for (const [, list] of archive.bookletQuestions) {
        list.sort((a, b) => a.page - b.page);
      }

      const groups: IndexedGroup[] = [...gMap.values()].map((g) => ({
        key: g.key,
        text: g.text,
        textLower: g.textLower,
        papers: [...g.papers],
        items: g.items.sort((a, b) => (b.year - a.year) || ((a.air || 9999) - (b.air || 9999))),
        toppersLower: [...g.toppers].join(' '),
      }));
      groups.sort((a, b) => b.items.length - a.items.length);

      const hostUnique = new Map<string, number>();
      let driveUrls = 0;
      let legacyVisionUrls = 0;
      let directPdfUrls = 0;
      for (const rawU of urls) {
        const u = resolveVisionUrlSync(rawU);
        const meta = urlMeta.get(u) || urlMeta.get(rawU);
        if (isLegacyVision(u, meta?.topper, meta?.paper)) legacyVisionUrls++;
        else if (extractDriveFileId(u)) driveUrls++;
        else directPdfUrls++;
        try {
          const h = new URL(u).hostname.toLowerCase();
          hostUnique.set(h, (hostUnique.get(h) || 0) + 1);
        } catch {
          // ignore
        }
      }

      const vStats = getVisionResolverStats();
      const hosts = [...hostUnique.entries()]
        .map(([host, uniqueUrls]) => {
          const questionRows = hostRows.get(host) || 0;
          if (host === 'cdn.visionias.in') {
            return {
              host,
              uniqueUrls,
              questionRows,
              category: 'legacy-403' as const,
              note: `All ${vStats.resolvedFilenames} downloadable VisionIAS links are mapped to visionias.in/_public/assets/. Remaining cdn.visionias.in booklets are marked unavailable for download by VisionIAS (HTTP 403).`,
            };
          }
          if (host === 'drive.google.com') {
            return {
              host,
              uniqueUrls,
              questionRows,
              category: 'drive' as const,
              note: 'Drive /preview ignores #page=N. Proxied into PDF.js via direct download for exact page jumps.',
            };
          }
          if (isAllowedPdfHost(host)) {
            return {
              host,
              uniqueUrls,
              questionRows,
              category: 'pdf-proxy' as const,
              note: host === 'forumias.com'
                ? 'Sends X-Frame-Options: SAMEORIGIN. Proxied with Range requests into PDF.js for exact page viewing.'
                : 'Streamed via Range-supporting PDF proxy into PDF.js for exact page jumps.',
            };
          }
          return {
            host,
            uniqueUrls,
            questionRows,
            category: 'other' as const,
            note: 'Opens directly in a new tab.',
          };
        })
        .sort((a, b) => b.uniqueUrls - a.uniqueUrls)
        .slice(0, 14);

      const paperOrder = ['GS1', 'GS2', 'GS3', 'GS4', 'Essay'];
      archive.generated = copiesRaw.generated || '';
      archive.groups = groups;
      archive.allRows = allRows;
      archive.toppersList = toppersList;
      archive.urlMeta = urlMeta;
      archive.syllabusNodes = syllabusNodes;
      archive.papers = paperOrder.filter((p) => papersSet.has(p));
      archive.years = [...yearsSet].sort((a, b) => b - a);
      archive.hosts = hosts;
      archive.stats = {
        ...archive.stats,
        questions: allRows.length,
        groups: groups.length,
        toppers: toppersList.length,
        copies: totalCopies,
        driveUrls,
        legacyVisionUrls,
        directPdfUrls,
        uniqueUrls: urls.length,
      };
      archive.modulesReady.toppers = true;
      archive.indexedRows = rows.length;
      archive.phase = 'ready';
      archive.message = 'All CivilsAtlas modules ready.';
    } catch (err) {
      archive.phase = 'error';
      archive.error = err instanceof Error ? err.message : String(err);
      archive.message = archive.error;
    } finally {
      archive.loadPromise = null;
    }
  })();
  archive.loadPromise = runner;
  return runner;
}

function matchesTopicKw(textLower: string, kws: string[] | null): boolean {
  if (!kws || kws.length === 0) return true;
  for (const kw of kws) if (textLower.includes(kw)) return true;
  return false;
}

async function resolveDriveDownload(fileId: string, rangeHeader: string | undefined): Promise<Response> {
  const baseUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
  const headers: Record<string, string> = { 'User-Agent': 'Mozilla/5.0 (compatible; CivilsAtlas/2.0)' };
  if (rangeHeader) headers['Range'] = rangeHeader;

  let res = await fetch(baseUrl, { headers, redirect: 'follow' });
  if (!res.ok && res.status !== 206) {
    return res;
  }
  const ct = res.headers.get('content-type') || '';

  if (ct.includes('text/html')) {
    const html = await res.text();
    const confirmMatch =
      html.match(/href="([^"]*export=download[^"]*confirm=[^"]+)"/i) ||
      html.match(/action="(https:\/\/drive\.usercontent\.google\.com\/download[^"]*)"/i);
    if (confirmMatch) {
      const nextUrl = confirmMatch[1].replace(/&amp;/g, '&');
      const parsed = new URL(nextUrl);
      if (isAllowedPdfHost(parsed.hostname)) {
        res = await fetch(parsed.href, { headers, redirect: 'follow' });
      }
    } else if (/does not exist|not found/i.test(html)) {
      return new Response(html, { status: 404, headers: { 'Content-Type': 'text/html' } });
    } else if (/ServiceLogin|Request access|You need access/i.test(html)) {
      return new Response(html, { status: 403, headers: { 'Content-Type': 'text/html' } });
    } else {
      throw new Error('DRIVE_CONFIRM_REQUIRED');
    }
  }
  return res;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  void loadArchive(false);

  const isExportAllowed = (req: express.Request): boolean => {
    if (process.env.ENABLE_REPO_EXPORT === 'true') return true;
    if (IS_PROD) return false;
    const host = String(req.headers.host || '').toLowerCase();
    const fwdHost = String(req.headers['x-forwarded-host'] || '').toLowerCase();
    if (host.startsWith('ais-pre-') || fwdHost.startsWith('ais-pre-')) return false;
    return true;
  };

  app.get('/api/status', (req, res) => {
    res.json({
      phase: archive.phase,
      message: archive.message,
      elapsedMs: Date.now() - archive.startedAt,
      indexedRows: archive.indexedRows,
      totalRows: archive.totalRows,
      overallPercent: computeOverallPercent(),
      files: archive.files,
      modulesReady: archive.modulesReady,
      error: archive.error,
      exportsEnabled: isExportAllowed(req),
      ready: archive.phase === 'ready',
    });
  });

  app.post('/api/retry', (req, res) => {
    const forceRefresh = Boolean(req.body && req.body.forceRefresh);
    if (archive.phase !== 'downloading' && archive.phase !== 'indexing') {
      void loadArchive(forceRefresh);
    }
    res.json({ ok: true, phase: archive.phase });
  });

  app.get('/api/meta', (_req, res) => {
    if (!archive.modulesReady.toppers) {
      res.status(202).json({ ready: false, phase: archive.phase, message: archive.message });
      return;
    }
    res.json({
      stats: archive.stats,
      papers: archive.papers.length ? archive.papers : ['GS1', 'GS2', 'GS3', 'GS4', 'Essay'],
      years: archive.years,
      syllabusNodes: archive.syllabusNodes.map(({ id, paper, label, title, kw }) => ({
        id,
        paper,
        label,
        title,
        kwCount: kw.length,
      })),
      hosts: archive.hosts,
      generated: archive.generated,
    });
  });

  // Toppers Archive Search
  app.post('/api/search', (req, res) => {
    if (!archive.modulesReady.toppers) {
      res.status(202).json({ ready: false, phase: archive.phase, message: archive.message });
      return;
    }
    const body = req.body || {};
    const mode = body.mode === 'allq' || body.mode === 'topper' ? body.mode : 'compare';
    const q = String(body.q || '').trim().toLowerCase();
    const paper = String(body.paper || '').trim();
    const topicId = String(body.topicId || '').trim();
    const extra = String(body.extra || '').trim();
    const statusFilter =
      body.status === 'done' ||
      body.status === 'review' ||
      body.status === 'na' ||
      body.status === 'broken' ||
      body.status === 'pending'
        ? body.status
        : '';
    const limit = Math.max(10, Math.min(80, Number(body.limit) || 40));
    let page = Math.max(1, Number(body.page) || 1);

    const hasKeyArrays = Array.isArray(body.doneKeys) || Array.isArray(body.reviewKeys) || Array.isArray(body.naKeys);
    const doneKeySet = new Set<string>(Array.isArray(body.doneKeys) ? body.doneKeys.map(String) : []);
    const reviewKeySet = new Set<string>(Array.isArray(body.reviewKeys) ? body.reviewKeys.map(String) : []);
    const naKeySet = new Set<string>(Array.isArray(body.naKeys) ? body.naKeys.map(String) : []);
    const doneSet = new Set<string>(Array.isArray(body.doneUrls) ? body.doneUrls.map(String) : []);
    const reviewSet = new Set<string>(Array.isArray(body.reviewUrls) ? body.reviewUrls.map(String) : []);
    const naSet = new Set<string>(Array.isArray(body.naUrls) ? body.naUrls.map(String) : []);
    const brokenSet = new Set<string>(Array.isArray(body.brokenUrls) ? body.brokenUrls.map(String) : []);
    const getCopyStatus = (url: string) =>
      brokenSet.has(url) ? 'broken' : doneSet.has(url) ? 'done' : reviewSet.has(url) ? 'review' : naSet.has(url) ? 'na' : '';
    const getAnswerStatus = (url: string, pg: number) => {
      if (brokenSet.has(url)) return 'broken';
      if (hasKeyArrays) {
        const ak = `ans:${url}#p${pg}`;
        return doneKeySet.has(ak) ? 'done' : reviewKeySet.has(ak) ? 'review' : naKeySet.has(ak) ? 'na' : '';
      }
      return getCopyStatus(url);
    };

    const topicNode = topicId ? archive.syllabusNodes.find((n) => n.id === topicId) : undefined;
    const kws = topicNode ? topicNode.kw : null;

    if (mode === 'compare') {
      const minCount = Number(extra) || 1;
      const hits: IndexedGroup[] = [];
      for (const g of archive.groups) {
        if (g.items.length < minCount) continue;
        if (paper && !g.papers.includes(paper)) continue;
        if (kws && !matchesTopicKw(g.textLower, kws)) continue;
        if (statusFilter && !g.items.some((it) => { const st = getAnswerStatus(it.url, it.page); return statusFilter === 'pending' ? !st : st === statusFilter; })) continue;
        if (q && !g.textLower.includes(q) && !g.toppersLower.includes(q)) continue;
        hits.push(g);
      }
      const total = hits.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      if (page > totalPages) page = totalPages;
      res.json({ mode, total, page, limit, totalPages, groups: hits.slice((page - 1) * limit, page * limit) });
      return;
    }

    if (mode === 'allq') {
      const yearNum = extra ? Number(extra) : 0;
      const hits: IndexedRow[] = [];
      for (const r of archive.allRows) {
        if (paper && r.paper !== paper) continue;
        if (yearNum && r.year !== yearNum) continue;
        if (kws && !matchesTopicKw(r.qLower, kws)) continue;
        if (statusFilter) {
          const st = getAnswerStatus(r.url, r.page);
          if (statusFilter === 'pending' ? Boolean(st) : st !== statusFilter) continue;
        }
        if (q && !r.searchLower.includes(q)) continue;
        hits.push(r);
      }
      const total = hits.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      if (page > totalPages) page = totalPages;
      res.json({ mode, total, page, limit, totalPages, rows: hits.slice((page - 1) * limit, page * limit) });
      return;
    }

    const yearNum = extra ? Number(extra) : 0;
    const hits: Array<{ name: string; air: number; year: number; copies: IndexedTopper['copies'] }> = [];
    for (const t of archive.toppersList) {
      if (yearNum && t.year !== yearNum) continue;
      if (q && !t.searchLower.includes(q)) continue;
      const fCopies = t.copies.filter((c) => {
        if (paper && c.paper !== paper) return false;
        if (statusFilter) {
          const st = getCopyStatus(c.url);
          if (statusFilter === 'pending' ? Boolean(st) : st !== statusFilter) return false;
        }
        return true;
      });
      if (!fCopies.length) continue;
      hits.push({ name: t.name, air: t.air, year: t.year, copies: fCopies });
    }
    const total = hits.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    if (page > totalPages) page = totalPages;
    res.json({ mode, total, page, limit, totalPages, toppers: hits.slice((page - 1) * limit, page * limit) });
  });

  // Booklet Jump Index
  app.get('/api/booklet', (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing url parameter' });
      return;
    }
    const meta = archive.urlMeta.get(rawUrl) || { topper: 'Unknown', air: 0, year: 0, paper: '', source: '' };
    const resolvedUrl = resolveVisionUrlSync(rawUrl);
    const questions = archive.bookletQuestions.get(resolvedUrl) || archive.bookletQuestions.get(rawUrl) || [];
    res.json({
      url: rawUrl,
      resolvedUrl,
      ...meta,
      isLegacyVision: isLegacyVision(resolvedUrl, meta.topper, meta.paper),
      isDrive: Boolean(extractDriveFileId(resolvedUrl)),
      driveFileId: extractDriveFileId(resolvedUrl),
      questions,
    });
  });

  // GS Bank API
  app.get('/api/gs/meta', (_req, res) => {
    if (!archive.modulesReady.gs) {
      res.status(202).json({ ready: false });
      return;
    }
    res.json({
      totalQuestions: archive.gsQuestions.length,
      totalPyqs: archive.gsPyqs.length,
      totalFiles: archive.gsFileCount,
      papers: archive.gsPapers,
      subjects: archive.gsSubjects,
      years: archive.gsYears,
    });
  });

  app.post('/api/gs/search', (req, res) => {
    if (!archive.modulesReady.gs) {
      res.status(202).json({ ready: false });
      return;
    }
    const { tab = 'questions', q = '', paper = '', subject = '', year = '', page = 1, limit = 30 } = req.body || {};
    const ql = String(q).trim().toLowerCase();
    const lim = Math.max(10, Math.min(80, Number(limit) || 30));
    let pg = Math.max(1, Number(page) || 1);

    if (tab === 'pyqs') {
      const yNum = Number(year) || 0;
      const hits = archive.gsPyqs.filter((item) => {
        if (paper && item.paper !== paper) return false;
        if (subject && item.topic !== subject) return false;
        if (yNum && item.year !== yNum) return false;
        if (ql && !item.searchLower.includes(ql)) return false;
        return true;
      });
      const total = hits.length;
      const totalPages = Math.max(1, Math.ceil(total / lim));
      if (pg > totalPages) pg = totalPages;
      res.json({ tab, total, page: pg, totalPages, pyqs: hits.slice((pg - 1) * lim, pg * lim) });
      return;
    }

    const hits = archive.gsQuestions.filter((item) => {
      if (paper && item.paper !== paper) return false;
      if (subject && item.subject !== subject) return false;
      if (ql && !item.searchLower.includes(ql)) return false;
      return true;
    });
    const total = hits.length;
    const totalPages = Math.max(1, Math.ceil(total / lim));
    if (pg > totalPages) pg = totalPages;
    res.json({ tab, total, page: pg, totalPages, items: hits.slice((pg - 1) * lim, pg * lim) });
  });

  // Essay Sheet API
  app.get('/api/essay', (_req, res) => {
    if (!archive.modulesReady.essay || !archive.essayData) {
      res.status(202).json({ ready: false });
      return;
    }
    res.json(archive.essayData);
  });

  // Optionals API
  app.get('/api/optionals/meta', (_req, res) => {
    if (!archive.modulesReady.optionals) {
      res.status(202).json({ ready: false });
      return;
    }
    res.json({
      totalBooklets: archive.optionalBooklets.length,
      totalQuestions: archive.optionalQuestions.length,
      subjects: archive.optionalSubjects,
      years: archive.optionalYears,
      taxonomy: archive.optionalTaxonomy,
    });
  });

  app.post('/api/optionals/search', (req, res) => {
    if (!archive.modulesReady.optionals) {
      res.status(202).json({ ready: false });
      return;
    }
    const {
      mode = 'questions',
      q = '',
      subject = '',
      paper = '',
      subTheme = '',
      topic = '',
      year = '',
      page = 1,
      limit = 24,
    } = req.body || {};
    const ql = String(q).trim().toLowerCase();
    const subjF = String(subject).trim();
    const paperF = String(paper).trim();
    const subF = String(subTheme).trim();
    const topicF = String(topic).trim().toLowerCase();
    const yNum = Number(year) || 0;
    const lim = Math.max(10, Math.min(80, Number(limit) || 24));
    let pg = Math.max(1, Number(page) || 1);

    if (mode === 'questions') {
      const hits = archive.optionalQuestions.filter((item) => {
        if (subjF && item.subject !== subjF) return false;
        if (paperF && item.paper !== paperF) return false;
        if (subF && item.subTheme !== subF) return false;
        if (topicF && !item.searchLower.includes(topicF) && item.topic.toLowerCase() !== topicF) return false;
        if (yNum && item.year !== yNum) return false;
        if (ql && !item.searchLower.includes(ql)) return false;
        return true;
      });
      const total = hits.length;
      const totalPages = Math.max(1, Math.ceil(total / lim));
      if (pg > totalPages) pg = totalPages;
      res.json({ mode: 'questions', total, page: pg, totalPages, questions: hits.slice((pg - 1) * lim, pg * lim) });
      return;
    }

    const hits = archive.optionalBooklets.filter((item) => {
      if (subjF && item.subject !== subjF) return false;
      if (paperF && !item.themes.includes(paperF)) return false;
      if (subF && !item.subThemes.includes(subF)) return false;
      if (topicF && !item.searchLower.includes(topicF)) return false;
      if (yNum && item.year !== yNum) return false;
      if (ql && !item.searchLower.includes(ql)) return false;
      return true;
    });
    const total = hits.length;
    const totalPages = Math.max(1, Math.ceil(total / lim));
    if (pg > totalPages) pg = totalPages;
    res.json({ mode: 'booklets', total, page: pg, totalPages, items: hits.slice((pg - 1) * lim, pg * lim) });
  });

  // Sociology Optional API
  app.get('/api/sociology/meta', (_req, res) => {
    if (!archive.modulesReady.sociology) {
      res.status(202).json({ ready: false });
      return;
    }
    res.json({
      totalQuestions: archive.socQuestions.length,
      totalFiles: archive.socFiles.length,
      totalPageIndex: archive.socPageIndexCount,
      files: archive.socFiles,
      papers: archive.socPapers,
      themes: archive.socThemes,
      thinkers: archive.socThinkers,
      taxonomy: archive.socTaxonomy,
    });
  });

  app.post('/api/sociology/search', (req, res) => {
    if (!archive.modulesReady.sociology) {
      res.status(202).json({ ready: false });
      return;
    }
    const {
      q = '',
      paper = '',
      theme = '',
      subTheme = '',
      topic = '',
      thinker = '',
      fileIdx = '',
      page = 1,
      limit = 30,
    } = req.body || {};
    const ql = String(q).trim().toLowerCase();
    const paperF = String(paper).trim();
    const themeF = String(theme).trim().toLowerCase();
    const subF = String(subTheme).trim().toLowerCase();
    const topicF = String(topic).trim().toLowerCase();
    const thinkerF = String(thinker).trim().toLowerCase();
    const fFilter = fileIdx !== '' && fileIdx !== undefined ? Number(fileIdx) : -1;
    const lim = Math.max(10, Math.min(80, Number(limit) || 30));
    let pg = Math.max(1, Number(page) || 1);

    const hits = archive.socQuestions.filter((item) => {
      if (fFilter >= 0 && item.fileIdx !== fFilter) return false;
      if (paperF && item.paper !== paperF) return false;
      if (themeF && item.theme.toLowerCase() !== themeF) return false;
      if (subF && item.subTheme.toLowerCase() !== subF) return false;
      if (topicF && item.subTopic.toLowerCase() !== topicF && !item.searchLower.includes(topicF)) return false;
      if (thinkerF && !item.thinkers.some((t) => t.toLowerCase() === thinkerF) && !item.searchLower.includes(thinkerF)) return false;
      if (ql && !item.searchLower.includes(ql)) return false;
      return true;
    });
    const total = hits.length;
    const totalPages = Math.max(1, Math.ceil(total / lim));
    if (pg > totalPages) pg = totalPages;
    res.json({ total, page: pg, totalPages, items: hits.slice((pg - 1) * lim, pg * lim) });
  });

  // Practice & Mock Generator API (backed by real indexed datasets)
  app.get('/api/practice/subjects', (_req, res) => {
    if (!archive.modulesReady.gs && !archive.modulesReady.toppers) {
      res.status(202).json({ ready: false });
      return;
    }
    const counts = new Map<string, { name: string; paper: string; count: number }>();
    for (const q of archive.gsQuestions) {
      if (!q.subject) continue;
      const key = `${q.paper}|${q.subject}`;
      const existing = counts.get(key);
      if (existing) existing.count++;
      else counts.set(key, { name: q.subject, paper: q.paper, count: 1 });
    }
    const subjects = [...counts.values()].sort((a, b) => b.count - a.count);
    res.json({
      papers: archive.gsPapers.length ? archive.gsPapers : ['GS1', 'GS2', 'GS3', 'GS4'],
      subjects,
      pyqYears: archive.gsYears,
      essayCount: archive.essayData?.essays.length || 0,
      sociologyCount: archive.socQuestions.length,
    });
  });

  app.post('/api/practice/generate', (req, res) => {
    if (!archive.modulesReady.gs && !archive.modulesReady.toppers) {
      res.status(202).json({ ready: false });
      return;
    }
    const body = req.body || {};
    const testType = String(body.testType || 'half');
    const paper = String(body.paper || '').trim();
    const subject = String(body.subject || '').trim();
    const topicId = String(body.topicId || '').trim();
    const yearNum = Number(body.year) || 0;
    const kw = String(body.q || '').trim().toLowerCase();
    const defaultCount =
      testType === 'full' ? 20 : testType === 'essay' ? 2 : testType === 'brainstorm' ? 8 : 10;
    const desiredCount = Math.max(1, Math.min(25, Number(body.count) || defaultCount));

    const shuffle = <T,>(arr: T[]): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const parseMarks = (raw: string, idx: number, fallback15From: number): number => {
      const m = String(raw || '').match(/(\d+)/);
      if (m) {
        const n = Number(m[1]);
        if (n >= 10 && n <= 20) return n >= 13 ? 15 : 10;
      }
      return idx < fallback15From ? 10 : 15;
    };

    type OutQ = {
      id: string;
      text: string;
      paper: string;
      subject: string;
      marks: number;
      year?: number;
      source?: string;
      excerpt?: string;
      url?: string;
      page?: number;
      isDrive?: boolean;
      isLegacyVision?: boolean;
    };

    let output: OutQ[] = [];
    let title = 'Practice Test';

    if (testType === 'essay' && archive.essayData) {
      const pool = kw
        ? archive.essayData.essays.filter((e) => (e.question || e.title).toLowerCase().includes(kw))
        : archive.essayData.essays.filter((e) => Boolean(e.question));
      const picked = shuffle(pool).slice(0, desiredCount);
      output = picked.map((e) => ({
        id: `essay:${e.id}`,
        text: e.question || e.title,
        paper: 'Essay',
        subject: 'Essay',
        marks: 125,
        source: e.title,
        url: e.hwUrl || e.tyUrl || undefined,
        page: 1,
        isDrive: Boolean(extractDriveFileId(e.hwUrl || e.tyUrl || '')),
        isLegacyVision: false,
      }));
      title = `Essay Practice Set (${output.length})`;
    } else if (testType === 'pyq' && archive.gsPyqs.length > 0) {
      const pool = archive.gsPyqs.filter((item) => {
        if (paper && item.paper !== paper) return false;
        if (subject && item.topic !== subject) return false;
        if (yearNum && item.year !== yearNum) return false;
        if (kw && !item.searchLower.includes(kw)) return false;
        return item.question.length > 25;
      });
      const picked = shuffle(pool).slice(0, desiredCount);
      const half = Math.ceil(picked.length / 2);
      output = picked.map((it, idx) => ({
        id: `pyq:${it.year}:${it.paper}:${idx}:${it.question.slice(0, 20)}`,
        text: it.question,
        paper: it.paper,
        subject: it.topic || it.paper,
        marks: parseMarks(it.marks, idx, half),
        year: it.year || undefined,
        source: `UPSC PYQ${it.year ? ` ${it.year}` : ''}`,
      }));
      title = `Mains PYQ Set${paper ? ` · ${paper}` : ''}${yearNum ? ` · ${yearNum}` : ''}`;
    } else if (testType === 'topic' && topicId) {
      const node = archive.syllabusNodes.find((n) => n.id === topicId);
      const kws = node ? node.kw : [];
      const gsPool = archive.gsQuestions.filter((item) => {
        if (node && item.paper !== node.paper) return false;
        if (kws.length && !matchesTopicKw(item.searchLower, kws)) return false;
        return item.question.length > 25;
      });
      const sourcePool = gsPool.length >= 3 ? gsPool : archive.gsQuestions.filter((item) => !node || item.paper === node.paper);
      const picked = shuffle(sourcePool).slice(0, desiredCount);
      const half = Math.ceil(picked.length / 2);
      output = picked.map((it, idx) => ({
        id: `gs:${it.id}`,
        text: it.question,
        paper: it.paper,
        subject: it.subject || node?.title || it.paper,
        marks: idx < half ? 10 : 15,
        source: it.fileName,
        excerpt: it.excerpt || undefined,
        url: it.url || undefined,
        page: it.page || 1,
        isDrive: it.isDrive,
        isLegacyVision: it.isLegacyVision,
      }));
      title = node ? `Topic Drill · ${node.paper} ${node.title.slice(0, 36)}` : 'Syllabus Topic Drill';
    } else {
      const pool = archive.gsQuestions.filter((item) => {
        if (paper && item.paper !== paper) return false;
        if (subject && item.subject !== subject) return false;
        if (kw && !item.searchLower.includes(kw)) return false;
        return item.question.length > 30;
      });
      const basePool = pool.length ? pool : archive.gsQuestions.filter((item) => item.question.length > 30);
      const livePool = basePool.filter((item) => !item.isLegacyVision);
      const effectivePool = livePool.length >= desiredCount ? livePool : basePool;
      const picked = shuffle(effectivePool).slice(0, desiredCount);
      const half = Math.ceil(picked.length / 2);
      output = picked.map((it, idx) => ({
        id: `gs:${it.id}`,
        text: it.question,
        paper: it.paper,
        subject: it.subject || it.paper,
        marks: idx < half ? 10 : 15,
        source: it.fileName,
        excerpt: it.excerpt || undefined,
        url: it.url || undefined,
        page: it.page || 1,
        isDrive: it.isDrive,
        isLegacyVision: it.isLegacyVision,
      }));
      if (testType === 'full') title = `Full-Length Mock${paper ? ` · ${paper}` : ' · GS'}`;
      else if (testType === 'half') title = `Half-Length Mock${paper ? ` · ${paper}` : ' · GS'}`;
      else if (testType === 'subject') title = `Subject-Wise Test${subject ? ` · ${subject}` : paper ? ` · ${paper}` : ''}`;
      else if (testType === 'brainstorm') title = `Rapid Brainstorm Sprint${paper ? ` · ${paper}` : ''}`;
    }

    // Sort 10-markers before 15-markers for authentic UPSC Mains flow
    output.sort((a, b) => a.marks - b.marks);

    res.json({
      title,
      testType,
      count: output.length,
      questions: output,
    });
  });

  // Serve Prelims PYQ standalone HTML directly
  app.get('/prelims/index.html', async (_req, res) => {
    try {
      const html = await fetchTextWithFallback('prelims/index.html', 'prelims-index.html', false);
      archive.modulesReady.prelims = true;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(rebrandStaticText(html));
    } catch (err) {
      res.status(502).send(`Failed to load Prelims PYQ page: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  // SSRF-safe Range-supporting PDF proxy
  app.get('/api/pdf', async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) {
      res.status(400).json({ error: 'missing_url', message: 'Missing PDF url parameter.' });
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'invalid_url', message: 'Invalid PDF URL.' });
      return;
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      res.status(400).json({ error: 'invalid_protocol', message: 'Only HTTP/HTTPS PDF URLs are allowed.' });
      return;
    }
    let targetHref = parsed.href;
    if (isLegacyVisionRaw(targetHref)) {
      const meta = archive.urlMeta.get(targetHref);
      const resolved = await resolveVisionUrlLive(targetHref, meta?.topper, meta?.paper);
      if (!resolved) {
        const fn = extractVisionFilename(targetHref);
        res.status(403).json({
          error: 'legacy_vision_403',
          message: `VisionIAS does not currently provide a public download for this booklet${fn ? ` (${fn})` : ''}. Use "Find Archived Copy" below to search.`,
        });
        return;
      }
      targetHref = resolved;
      parsed = new URL(targetHref);
    }
    if (!isAllowedPdfHost(parsed.hostname)) {
      res.status(403).json({
        error: 'host_not_allowed',
        message: `Host ${parsed.hostname} is not on the CivilsAtlas PDF allowlist. Open the original link in a new tab.`,
      });
      return;
    }

    const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : undefined;
    const driveId = extractDriveFileId(parsed.href);
    const isVisionHost = /(^|\.)visionias\.in$/i.test(parsed.hostname);

    const fetchWithRetry = async (href: string, headers: Record<string, string>) => {
      let lastErr: unknown;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const resp = await fetch(href, { headers, redirect: 'follow' });
          if (resp.status >= 502 && resp.status <= 504 && attempt === 0) continue;
          return resp;
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr;
    };

    try {
      const reqHeaders: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0 (compatible; CivilsAtlas/2.0)',
        ...(isVisionHost ? { Referer: 'https://visionias.in/resources/toppers-answer-copy/' } : {}),
        ...(rangeHeader ? { Range: rangeHeader } : {}),
      };
      const upstream = driveId
        ? await resolveDriveDownload(driveId, rangeHeader)
        : await fetchWithRetry(parsed.href, reqHeaders);

      if (upstream.url) {
        try {
          const finalHost = new URL(upstream.url).hostname;
          if (!isAllowedPdfHost(finalHost)) {
            res.status(403).json({ error: 'redirect_blocked', message: 'PDF redirected to an untrusted host.' });
            return;
          }
        } catch {
          // ignore
        }
      }

      if (!upstream.ok && upstream.status !== 206) {
        const status =
          upstream.status === 404
            ? 404
            : upstream.status === 403 || upstream.status === 401
              ? 403
              : 502;
        res.status(status).json({
          error: `upstream_${upstream.status}`,
          message:
            status === 404
              ? 'This file no longer exists or was removed by its owner (HTTP 404).'
              : status === 403
                ? `Access to this file is blocked or restricted (HTTP ${upstream.status}).`
                : `The document host returned HTTP ${upstream.status}.`,
        });
        return;
      }

      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        res.status(422).json({ error: 'not_pdf', message: 'The document host returned a web page instead of a PDF file.' });
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');

      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (!upstream.body) {
        res.end();
        return;
      }
      const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      req.on('close', () => nodeStream.destroy());
      nodeStream.pipe(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'DRIVE_CONFIRM_REQUIRED') {
        res.status(422).json({
          error: 'drive_confirm',
          message: 'Google Drive requires confirmation for this file. Switch to Drive Preview or open in a new tab.',
        });
        return;
      }
      res.status(502).json({ error: 'proxy_error', message: `Failed to fetch PDF: ${msg}` });
    }
  });

  // Download standalone patched toppers.html (owner/dev only unless ENABLE_REPO_EXPORT=true)
  app.get('/api/fixed-toppers.html', (req, res) => {
    if (!isExportAllowed(req)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="toppers.html"');
    res.send(buildPatchedToppersHtml());
  });

  // Build/pack the EXACT compiled React CivilsAtlas app (base: './', VITE_STATIC_MODE=true)
  // for zero-server GitHub Pages deployment (owner/dev only unless ENABLE_REPO_EXPORT=true).
  const buildRedirectShim = (defaultView: string) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>CivilsAtlas</title>
  <script>
    (function () {
      var hash = window.location.hash && window.location.hash !== '#' ? window.location.hash : '#${defaultView}';
      window.location.replace('./index.html' + hash);
    })();
  </script>
</head>
<body style="font-family:system-ui,sans-serif;padding:2rem;color:#333;">
  Redirecting to <a href="./index.html#${defaultView}">CivilsAtlas</a>…
</body>
</html>
`;

  const buildStaticSiteZipBuffer = async (folderName: string) => {
    const baseDir = path.resolve(process.cwd());
    const distGhDir = path.resolve(baseDir, 'dist-gh');

    // Ensure dist-gh exists (build via Vite JS API if missing)
    if (!fs.existsSync(path.join(distGhDir, 'index.html'))) {
      const { build: viteBuild } = await import('vite');
      process.env.VITE_STATIC_MODE = 'true';
      try {
        await viteBuild({
          base: './',
          build: {
            outDir: distGhDir,
            emptyOutDir: true,
          },
          define: {
            'import.meta.env.VITE_STATIC_MODE': JSON.stringify('true'),
          },
        });
      } finally {
        delete process.env.VITE_STATIC_MODE;
      }
    }

    const zip = new JSZip();
    const root = zip.folder(folderName)!;

    // 1. Copy every compiled file from dist-gh/ (exact React UI, CSS, JS, bundled images, pdf.worker)
    const walkDist = async (absDir: string, relPrefix: string) => {
      const entries = await fs.promises.readdir(absDir, { withFileTypes: true });
      for (const entry of entries) {
        const childAbs = path.resolve(absDir, entry.name);
        if (!childAbs.startsWith(distGhDir + path.sep)) continue;
        const childRel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        if (childRel === 'assets/aistudio' || childRel.startsWith('assets/aistudio/')) continue;
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          await walkDist(childAbs, childRel);
        } else if (entry.isFile()) {
          root.file(childRel, await fs.promises.readFile(childAbs));
        }
      }
    };
    await walkDist(distGhDir, '');

    // 2. GitHub Pages essentials + legacy route shims (e.g. gs.html#sociology -> index.html#sociology)
    root.file('.nojekyll', '');
    root.file('404.html', buildRedirectShim('home'));
    root.file('toppers.html', buildRedirectShim('toppers'));
    root.file('gs.html', buildRedirectShim('gs'));
    root.file('essay.html', buildRedirectShim('essay'));
    root.file('optionals.html', buildRedirectShim('optionals'));
    root.file('sociology.html', buildRedirectShim('sociology'));
    root.file('Code.gs', buildCodeGs());
    root.file('pdf-proxy-worker.js', buildCloudflarePdfProxyWorker(Array.from(ALLOWED_PDF_HOSTS)));
    root.file('README.md', buildGithubPagesReadmeMd());

    // 3. Include prelims/index.html (relative iframe target)
    try {
      const prelimsHtml = await fetchTextWithFallback('prelims/index.html', 'prelims-index.html', false);
      root.folder('prelims')!.file('index.html', rebrandStaticText(prelimsHtml));
    } catch {
      // skip if unreachable
    }

    // 4. Include all 8 JSON datasets from local cache (with ALL resolved VisionIAS _public/assets links)
    const dataFolder = root.folder('data')!;
    for (const spec of FILE_SPECS) {
      const cachePath = path.join(CACHE_DIR, spec.name);
      if (fs.existsSync(cachePath)) {
        const text = await fs.promises.readFile(cachePath, 'utf8');
        const rewritten = spec.name.includes('topperscopy-') ? rewriteJsonVisionUrls(text) : text;
        dataFolder.file(spec.name, rewritten);
      }
    }

    return zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 5 },
    });
  };

  app.get('/api/download-github-pages.zip', async (req, res) => {
    if (!isExportAllowed(req)) {
      res.status(404).end();
      return;
    }
    try {
      const zipBuffer = await buildStaticSiteZipBuffer('CivilsAtlas-GitHubPages');
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="CivilsAtlas-GitHubPages.zip"');
      res.setHeader('Content-Length', String(zipBuffer.byteLength));
      res.setHeader('Cache-Control', 'no-store');
      res.send(zipBuffer);
    } catch (err) {
      res.status(500).json({ error: `Failed to generate GitHub Pages zip: ${err instanceof Error ? err.message : String(err)}` });
    }
  });

  app.get('/api/download-v2-repo.zip', async (req, res) => {
    if (!isExportAllowed(req)) {
      res.status(404).end();
      return;
    }
    try {
      const zipBuffer = await buildStaticSiteZipBuffer('CivilsAtlas-GitHubPages');
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="CivilsAtlas-GitHubPages.zip"');
      res.setHeader('Content-Length', String(zipBuffer.byteLength));
      res.setHeader('Cache-Control', 'no-store');
      res.send(zipBuffer);
    } catch (err) {
      res.status(500).json({ error: `Failed to generate repo zip: ${err instanceof Error ? err.message : String(err)}` });
    }
  });

  // Minimal patch zip: ONLY changed files to replace in GitHub repo (excludes unchanged ~27 MB data/ & prelims/)
  const buildStaticPatchZipBuffer = async (folderName: string) => {
    const baseDir = path.resolve(process.cwd());
    const distGhDir = path.resolve(baseDir, 'dist-gh');

    if (!fs.existsSync(path.join(distGhDir, 'index.html'))) {
      const { build: viteBuild } = await import('vite');
      process.env.VITE_STATIC_MODE = 'true';
      try {
        await viteBuild({
          base: './',
          build: {
            outDir: distGhDir,
            emptyOutDir: true,
          },
          define: {
            'import.meta.env.VITE_STATIC_MODE': JSON.stringify('true'),
          },
        });
      } finally {
        delete process.env.VITE_STATIC_MODE;
      }
    }

    const zip = new JSZip();
    const root = zip.folder(folderName)!;

    const walkDist = async (absDir: string, relPrefix: string) => {
      const entries = await fs.promises.readdir(absDir, { withFileTypes: true });
      for (const entry of entries) {
        const childAbs = path.resolve(absDir, entry.name);
        if (!childAbs.startsWith(distGhDir + path.sep)) continue;
        const childRel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        if (childRel === 'assets/aistudio' || childRel.startsWith('assets/aistudio/')) continue;
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          await walkDist(childAbs, childRel);
        } else if (entry.isFile()) {
          root.file(childRel, await fs.promises.readFile(childAbs));
        }
      }
    };
    await walkDist(distGhDir, '');

    root.file('.nojekyll', '');
    root.file('404.html', buildRedirectShim('home'));
    root.file('toppers.html', buildRedirectShim('toppers'));
    root.file('gs.html', buildRedirectShim('gs'));
    root.file('essay.html', buildRedirectShim('essay'));
    root.file('optionals.html', buildRedirectShim('optionals'));
    root.file('sociology.html', buildRedirectShim('sociology'));
    root.file('Code.gs', buildCodeGs());
    root.file('pdf-proxy-worker.js', buildCloudflarePdfProxyWorker(Array.from(ALLOWED_PDF_HOSTS)));
    root.file('PATCH_README.md', buildGhPatchReadmeMd());

    return zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 5 },
    });
  };

  app.get('/api/download-gh-patch.zip', async (req, res) => {
    if (!isExportAllowed(req)) {
      res.status(404).end();
      return;
    }
    try {
      const zipBuffer = await buildStaticPatchZipBuffer('CivilsAtlas-GH-Patch');
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="CivilsAtlas-GH-Patch.zip"');
      res.setHeader('Content-Length', String(zipBuffer.byteLength));
      res.setHeader('Cache-Control', 'no-store');
      res.send(zipBuffer);
    } catch (err) {
      res.status(500).json({ error: `Failed to generate GitHub patch zip: ${err instanceof Error ? err.message : String(err)}` });
    }
  });

  // Download optional Cloudflare Worker PDF proxy script (no secrets)
  app.get('/api/pdf-proxy-worker.js', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="pdf-proxy-worker.js"');
    res.send(buildCloudflarePdfProxyWorker(Array.from(ALLOWED_PDF_HOSTS)));
  });

  // Download Google Apps Script backend (Code.gs) for personal Google Sheets progress sync
  app.get('/api/code.gs', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Code.gs"');
    res.send(buildCodeGs());
  });

  // Download COMPLETE production-ready full-stack deployment ZIP (owner/dev only unless ENABLE_REPO_EXPORT=true)
  app.get('/api/download-production.zip', async (req, res) => {
    if (!isExportAllowed(req)) {
      res.status(404).end();
      return;
    }
    try {
      const baseDir = path.resolve(process.cwd());
      const zip = new JSZip();
      const root = zip.folder('CivilsAtlas-Production')!;

      const ALLOWED_ROOT_FILES = [
        'package.json',
        'tsconfig.json',
        'vite.config.ts',
        'index.html',
        'metadata.json',
        '.env.example',
        '.gitignore',
        'server.ts',
      ];
      const ALLOWED_DIRS = ['src', 'server', 'dist', 'dist-server'];
      const SKIP_NAMES = new Set(['node_modules', '.git', '.cache', '.DS_Store', 'coverage']);

      const isAllowedRelFile = (relPath: string): boolean => {
        const name = path.basename(relPath);
        if (SKIP_NAMES.has(name)) return false;
        if (name.endsWith('.log')) return false;
        if (name.startsWith('.env') && name !== '.env.example') return false;
        return true;
      };

      const addSafeFile = async (absPath: string, zipRelPath: string) => {
        const resolved = path.resolve(absPath);
        if (!resolved.startsWith(baseDir + path.sep)) return;
        const stat = await fs.promises.lstat(resolved).catch(() => null);
        if (!stat || stat.isSymbolicLink() || !stat.isFile()) return;
        if (!isAllowedRelFile(zipRelPath)) return;
        const data = await fs.promises.readFile(resolved);
        root.file(zipRelPath, data);
      };

      const addSafeDir = async (dirName: string) => {
        const absDir = path.resolve(baseDir, dirName);
        if (!absDir.startsWith(baseDir + path.sep)) return;
        const dirStat = await fs.promises.lstat(absDir).catch(() => null);
        if (!dirStat || dirStat.isSymbolicLink() || !dirStat.isDirectory()) return;

        const walk = async (currentAbs: string, currentRel: string) => {
          const entries = await fs.promises.readdir(currentAbs, { withFileTypes: true });
          for (const entry of entries) {
            if (SKIP_NAMES.has(entry.name)) continue;
            const childAbs = path.resolve(currentAbs, entry.name);
            if (!childAbs.startsWith(baseDir + path.sep)) continue;
            const childRel = `${currentRel}/${entry.name}`;
            if (entry.isSymbolicLink()) continue;
            if (entry.isDirectory()) {
              await walk(childAbs, childRel);
            } else if (entry.isFile()) {
              await addSafeFile(childAbs, childRel);
            }
          }
        };

        await walk(absDir, dirName);
      };

      for (const f of ALLOWED_ROOT_FILES) {
        await addSafeFile(path.join(baseDir, f), f);
      }
      for (const d of ALLOWED_DIRS) {
        await addSafeDir(d);
      }

      // Bundle Code.gs + production container & deployment docs
      root.file('Code.gs', buildCodeGs());
      root.file('Dockerfile', buildProductionDockerfile());
      root.file('.dockerignore', buildProductionDockerignore());
      root.file('DEPLOY.md', buildProductionDeployMd());

      const zipBuffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 5 },
      });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="CivilsAtlas-Production.zip"');
      res.setHeader('Content-Length', String(zipBuffer.byteLength));
      res.send(zipBuffer);
    } catch (err) {
      res.status(500).json({ error: `Failed to generate production zip: ${err instanceof Error ? err.message : String(err)}` });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CivilsAtlas server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
