/**
 * Browser-side static API adapter for GitHub Pages (zero backend server required).
 * Activated ONLY when VITE_STATIC_MODE === 'true' (inside the GitHub Pages build).
 * Intercepts /api/* fetch calls and serves the exact same CivilsAtlas React app
 * directly from ./data/*.json (with all VisionIAS _public/assets links pre-resolved).
 */

type FileSpec = {
  key: string;
  name: string;
  label: string;
  module: string;
  approxBytes: number;
};

const FILE_SPECS: FileSpec[] = [
  { key: 'copies', name: 'topperscopy-copies.json', label: 'Toppers & Booklets', module: 'Toppers', approxBytes: 1673752 },
  { key: 'syllabus', name: 'topperscopy-syllabus.json', label: 'GS & Essay Syllabus', module: 'Toppers', approxBytes: 34097 },
  { key: 'questions', name: 'topperscopy-questions.json', label: 'Extracted Topper Questions', module: 'Toppers', approxBytes: 12948934 },
  { key: 'essay', name: 'essay-sheet-data.json', label: 'Essay Topper Sheet', module: 'Essay', approxBytes: 239043 },
  { key: 'gs', name: 'gs-data.json', label: 'GS Bank & PYQs', module: 'GS Bank', approxBytes: 4362951 },
  { key: 'optionals', name: 'topperscopy-optionals.json', label: 'Optional Subjects', module: 'Optionals', approxBytes: 3252068 },
  { key: 'optSyllabus', name: 'topperscopy-syllabus-optionals.json', label: 'Optional Syllabi', module: 'Optionals', approxBytes: 93365 },
  { key: 'sociology', name: 'sociology-excel-data.json', label: 'Sociology Optional Index', module: 'Sociology', approxBytes: 5389831 },
];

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

function isLegacyVision(url: string): boolean {
  return /^https?:\/\/cdn\.visionias\.in\/toppersanswerbooklet\//i.test(String(url || ''));
}

function matchesTopicKw(textLower: string, kws: string[]): boolean {
  for (let i = 0; i < kws.length; i++) {
    if (kws[i] && textLower.includes(kws[i])) return true;
  }
  return false;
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

function parseSociologyHierarchy(raw: string) {
  const cleaned = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return { paper: 'General', theme: 'General', subTheme: 'General', subTopic: '' };
  const m = cleaned.match(/^Paper\s*[–—-]*\s*(I{1,2}|1|2)\s*[:\-–—]\s*(.+)$/i);
  const paper = m
    ? `Paper ${m[1].toUpperCase() === 'II' || m[1] === '2' ? 'II' : 'I'}`
    : /\bpaper\s*[–—-]?\s*ii\b/i.test(cleaned)
      ? 'Paper II'
      : /\bpaper\s*[–—-]?\s*i\b/i.test(cleaned)
        ? 'Paper I'
        : 'General';
  const body = (m ? m[2] : cleaned).trim();
  const ns = body.match(/^(.+?)\s*[-–—]\s*(\d+\.\d+\.?\s*.+)$/);
  let rawTheme = '';
  let rawSub = '';
  if (ns) {
    rawTheme = ns[1].trim();
    rawSub = ns[2].trim();
  } else {
    const ps = body.split(/\s+[-–—]\s+/);
    rawTheme = ps[0].trim();
    rawSub = ps.slice(1).join(' – ').trim();
  }
  const theme =
    rawTheme.replace(/^\d+\.\s*/, '').replace(/\s*[–—-]\s*The Discipline$/i, ' – The Discipline').replace(/\s+/g, ' ').trim() ||
    'General';
  const canonicalTheme =
    theme.toLowerCase() === 'sociology'
      ? 'Sociology – The Discipline'
      : theme.toLowerCase() === 'fundamentals of sociology'
        ? 'Fundamentals of Sociology'
        : theme;
  let subTheme = rawSub || canonicalTheme;
  let subTopic = '';
  const sp = rawSub.split(/\s*[–—]\s+/);
  if (sp.length >= 2) {
    subTheme = sp[0].trim();
    subTopic = sp.slice(1).join(' – ').trim();
    if (subTopic.length > 96) subTopic = `${subTopic.slice(0, 93).trim()}…`;
  } else if (subTheme.length > 88) {
    subTopic = subTheme;
    subTheme = `${subTheme.slice(0, 84).trim()}…`;
  }
  return { paper, theme: canonicalTheme, subTheme: subTheme || canonicalTheme, subTopic };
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

/* eslint-disable @typescript-eslint/no-explicit-any */
const store: Record<string, any> = {
  phase: 'idle',
  message: 'Preparing CivilsAtlas archive…',
  startedAt: Date.now(),
  indexedRows: 0,
  totalRows: 0,
  error: undefined,
  files: FILE_SPECS.map((s) => ({
    name: s.name,
    label: s.label,
    module: s.module,
    status: 'pending',
    receivedBytes: 0,
    totalBytes: s.approxBytes,
    percent: 0,
  })),
  modulesReady: {
    toppers: false,
    gs: false,
    essay: false,
    optionals: false,
    sociology: false,
    prelims: true,
  },
  generated: '',
  groups: [],
  allRows: [],
  toppersList: [],
  urlMeta: new Map(),
  bookletQuestions: new Map(),
  syllabusNodes: [],
  papers: [],
  years: [],
  hosts: [],
  gsQuestions: [],
  gsPyqs: [],
  gsSubjects: [],
  gsPapers: [],
  gsYears: [],
  gsFileCount: 0,
  essayData: null,
  optionalBooklets: [],
  optionalQuestions: [],
  optionalSubjects: [],
  optionalYears: [],
  optionalTaxonomy: {},
  socFiles: [],
  socQuestions: [],
  socPageIndexCount: 0,
  socPapers: [],
  socThemes: [],
  socThinkers: [],
  socTaxonomy: {},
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
  let received = 0;
  let total = 0;
  for (const f of store.files) {
    received += Math.min(f.receivedBytes, f.totalBytes || f.receivedBytes);
    total += f.totalBytes || 1;
  }
  if (!total) return 0;
  if (store.phase === 'ready') return 100;
  return Math.min(99, Math.round((received / total) * 100));
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

async function fetchJsonWithProgress(nativeFetch: typeof fetch, specIdx: number): Promise<any> {
  const spec = FILE_SPECS[specIdx];
  const fState = store.files[specIdx];
  fState.status = 'downloading';
  fState.receivedBytes = 0;
  fState.percent = 0;
  const res = await nativeFetch(`./data/${spec.name}`);
  if (!res.ok) {
    fState.status = 'error';
    fState.error = `HTTP ${res.status}`;
    throw new Error(`${spec.name}: HTTP ${res.status}`);
  }
  if (!res.body) {
    const text = await res.text();
    fState.receivedBytes = text.length;
    fState.totalBytes = Math.max(fState.totalBytes, text.length);
    fState.percent = 100;
    fState.status = 'parsing';
    const parsed = JSON.parse(text);
    fState.status = 'ready';
    return parsed;
  }
  const enc = res.headers.get('content-encoding') || '';
  const cl = Number(res.headers.get('content-length')) || 0;
  const denom = !enc && cl > 0 ? cl : spec.approxBytes;
  fState.totalBytes = denom;

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    fState.receivedBytes = received;
    fState.percent = Math.min(99, Math.round((received / Math.max(denom, received)) * 100));
  }
  fState.totalBytes = Math.max(denom, received);
  fState.receivedBytes = fState.totalBytes;
  fState.percent = 100;
  fState.status = 'parsing';
  const merged = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  const text = new TextDecoder().decode(merged);
  const parsed = JSON.parse(text);
  fState.status = 'ready';
  return parsed;
}

function indexGs(raw: any) {
  const files = raw?.f || [];
  const topics = raw?.t || [];
  const qList = raw?.q || [];
  const yList = raw?.y || [];
  const paperNames: Record<number, string> = { 1: 'GS1', 2: 'GS2', 3: 'GS3', 4: 'GS4' };
  const subjectsSet = new Set<string>();
  const papersSet = new Set<string>();
  const yearsSet = new Set<number>();
  const gsQuestions: any[] = [];
  for (let i = 0; i < qList.length; i++) {
    const r = qList[i];
    const fObj = files[r[0]] || ['', ''];
    const tObj = topics[r[7]] || [r[6] || 0, '', '', ''];
    const paper = paperNames[r[6]] || paperNames[tObj[0]] || 'GS';
    const subject = String(tObj[1] || '').trim();
    if (subject) subjectsSet.add(subject);
    if (paper) papersSet.add(paper);
    const url = String(fObj[1] || '');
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
      isLegacyVision: isLegacyVision(url),
      searchLower: `${question} ${excerpt} ${subject} ${paper} ${fObj[0] || ''}`.toLowerCase(),
    });
    if (url && question) {
      let list = store.bookletQuestions.get(url);
      if (!list) {
        list = [];
        store.bookletQuestions.set(url, list);
      }
      if (!list.some((x: any) => x.page === page && x.text === question)) list.push({ page, text: question });
    }
  }
  const gsPyqs = yList
    .map((r: any) => {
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
    })
    .sort((a: any, b: any) => b.year - a.year);
  store.gsQuestions = gsQuestions;
  store.gsPyqs = gsPyqs;
  store.gsFileCount = files.length;
  store.gsSubjects = [...subjectsSet].sort();
  store.gsPapers = ['GS1', 'GS2', 'GS3', 'GS4'].filter((p) => papersSet.has(p));
  store.gsYears = [...yearsSet].sort((a, b) => b - a);
  store.stats.gsQuestions = gsQuestions.length;
  store.stats.gsPyqs = gsPyqs.length;
  store.modulesReady.gs = true;
}

function indexEssay(raw: any) {
  const essays = (raw?.essays || []).map((e: any, idx: number) => ({
    id: idx,
    fn: e.fn || `Essay-${idx + 1}.pdf`,
    title: e.t || `Booklet ${idx + 1}`,
    hwUrl: e.hwId ? driveViewUrl(e.hwId) : '',
    tyUrl: e.tyId ? driveViewUrl(e.tyId) : '',
    question: e.q || '',
    similar: e.sim || [],
  }));
  const pyqs = (raw?.pyqs || [])
    .map((p: any) => ({
      question: p.q || '',
      year: Number(p.y) || 0,
      categories: p.cats || [],
    }))
    .sort((a: any, b: any) => b.year - a.year);
  store.essayData = {
    generated: raw?.generated || '',
    notebookLmUrl: raw?.notebookLmUrl || '',
    essays,
    pyqs,
  };
  store.stats.essays = essays.length;
  store.stats.essayPyqs = pyqs.length;
  store.modulesReady.essay = true;
}

function indexOptionals(raw: any, optSylRaw: any) {
  const entries = raw?.entries || [];
  const subjCounts = new Map<string, number>();
  const subjQCounts = new Map<string, number>();
  const yearsSet = new Set<number>();
  const syllabusBySubj = new Map<string, any[]>();
  for (const [subj, obj] of Object.entries((optSylRaw?.papers || {}) as Record<string, any>)) {
    const nodes = (obj.nodes || []).map((n: any) => {
      const { subTheme, topics } = splitSyllabusTitle(n.t);
      return {
        id: n.id,
        paper: String(n.g || 'General').trim() || 'General',
        subTheme,
        title: n.t,
        topics,
        kwLower: (n.kw || []).map((k: any) => String(k).toLowerCase().trim()).filter((k: string) => k.length >= 3),
        count: 0,
      };
    });
    if (nodes.length) syllabusBySubj.set(subj, nodes);
  }
  const allQuestions: any[] = [];
  const list = entries.map((e: any, entryIdx: number) => {
    const subject = e.s || 'Other';
    const year = Number(e.y) || 0;
    const url = e.u || '';
    const isDrive = Boolean(extractDriveFileId(url));
    const legacy = isLegacyVision(url);
    subjCounts.set(subject, (subjCounts.get(subject) || 0) + 1);
    if (year) yearsSet.add(year);
    const qs = (e.q || []).map((q: any) => ({ page: Number(q[0]) || 1, text: String(q[1] || '') })).filter((q: any) => q.text);
    if (url && qs.length && !store.bookletQuestions.has(url)) {
      store.bookletQuestions.set(url, [...qs]);
    }
    const matchers = syllabusBySubj.get(subject) || [];
    const bThemes = new Set<string>();
    const bSubs = new Set<string>();
    qs.forEach((qItem: any, qi: number) => {
      const ql = qItem.text.toLowerCase();
      let bestNode: any = null;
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
          const hit = node.topics.find((tp: string) => {
            const tl = tp.toLowerCase();
            return ql.includes(tl) || (firstKw && tl.includes(firstKw));
          });
          matchedTopic = hit || firstKw || node.subTheme;
        }
      }
      const paper = bestNode ? bestNode.paper : 'General';
      const subTheme = bestNode ? bestNode.subTheme : 'Uncategorized';
      const topic = bestNode ? (matchedTopic ? matchedTopic.charAt(0).toUpperCase() + matchedTopic.slice(1) : bestNode.subTheme) : '';
      if (bestNode) {
        bestNode.count++;
        bThemes.add(paper);
        bSubs.add(subTheme);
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
        nodeId: bestNode ? bestNode.id : '',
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
      themes: [...bThemes],
      subThemes: [...bSubs],
      searchLower: `${e.t || ''} ${subject} ${e.src || ''} ${e.n || ''} ${year} air ${e.a || ''} ${[...bSubs].join(' ')} ${qs.map((x: any) => x.text).join(' ')}`.toLowerCase(),
    };
  });
  list.sort((a: any, b: any) => b.year - a.year || (a.air || 9999) - (b.air || 9999));
  allQuestions.sort((a: any, b: any) => b.year - a.year || (a.air || 9999) - (b.air || 9999));
  const taxonomy: Record<string, any[]> = {};
  for (const [subj, nodes] of syllabusBySubj) {
    taxonomy[subj] = nodes
      .map((n) => ({ id: n.id, paper: n.paper, subTheme: n.subTheme, title: n.title, topics: n.topics, count: n.count }))
      .sort((a, b) => a.paper.localeCompare(b.paper) || b.count - a.count || a.subTheme.localeCompare(b.subTheme));
  }
  store.optionalBooklets = list;
  store.optionalQuestions = allQuestions;
  store.optionalTaxonomy = taxonomy;
  store.optionalSubjects = [...subjCounts.entries()]
    .map(([name, count]) => ({ name, count, questionCount: subjQCounts.get(name) || 0 }))
    .sort((a, b) => b.count - a.count);
  store.optionalYears = [...yearsSet].sort((a, b) => b - a);
  store.stats.optionalBooklets = list.length;
  store.stats.optionalSubjects = store.optionalSubjects.length;
  store.modulesReady.optionals = true;
}

function indexSociology(raw: any) {
  const files = (raw?.files || []).map((f: any, idx: number) => ({
    idx,
    name: String(f[0] || `Sociology-${idx + 1}.pdf`),
    fileId: String(f[1] || ''),
    url: f[1] ? driveViewUrl(String(f[1])) : '',
  }));
  const paperCounts = new Map<string, number>();
  const themeCounts = new Map<string, { paper: string; name: string; count: number }>();
  const thinkerCounts = new Map<string, number>();
  const taxMap = new Map<string, Map<string, { count: number; subs: Map<string, { count: number; topics: Map<string, number> }> }>>();
  const qList = (raw?.questions || []).map((r: any) => {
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
    for (const th of thinkers) thinkerCounts.set(th, (thinkerCounts.get(th) || 0) + 1);
    if (!taxMap.has(paper)) taxMap.set(paper, new Map());
    const pThemes = taxMap.get(paper)!;
    if (!pThemes.has(theme)) pThemes.set(theme, { count: 0, subs: new Map() });
    const tEntry = pThemes.get(theme)!;
    tEntry.count++;
    if (!tEntry.subs.has(subTheme)) tEntry.subs.set(subTheme, { count: 0, topics: new Map() });
    const sEntry = tEntry.subs.get(subTheme)!;
    sEntry.count++;
    if (subTopic) sEntry.topics.set(subTopic, (sEntry.topics.get(subTopic) || 0) + 1);
    if (fObj.url && question) {
      let existing = store.bookletQuestions.get(fObj.url);
      if (!existing) {
        existing = [];
        store.bookletQuestions.set(fObj.url, existing);
      }
      if (!existing.some((x: any) => x.page === page && x.text === question)) existing.push({ page, text: question });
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
  const taxonomy: Record<string, any[]> = {};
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
  store.socFiles = files;
  store.socQuestions = qList;
  store.socPageIndexCount = (raw?.pageIndex || []).length;
  store.socPapers = [...paperCounts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name));
  store.socThemes = [...themeCounts.values()].sort((a, b) => a.paper.localeCompare(b.paper) || b.count - a.count);
  store.socThinkers = [...thinkerCounts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 120);
  store.socTaxonomy = taxonomy;
  store.stats.sociologyQuestions = qList.length;
  store.stats.sociologyFiles = files.length;
  store.modulesReady.sociology = true;
}

async function loadAllStatic(nativeFetch: typeof fetch): Promise<void> {
  if (store.loadPromise) return store.loadPromise;
  store.loadPromise = (async () => {
    store.startedAt = Date.now();
    store.phase = 'downloading';
    store.message = 'Loading CivilsAtlas archive in parallel…';
    store.error = undefined;
    try {
      const [copiesRaw, syllabusRaw, questionsRaw, essayRaw, gsRaw, optRaw, optSylRaw, socRaw] = await Promise.all([
        fetchJsonWithProgress(nativeFetch, 0),
        fetchJsonWithProgress(nativeFetch, 1).catch(() => ({})),
        fetchJsonWithProgress(nativeFetch, 2),
        fetchJsonWithProgress(nativeFetch, 3).then((d) => { indexEssay(d); return d; }).catch(() => null),
        fetchJsonWithProgress(nativeFetch, 4).then((d) => { indexGs(d); return d; }).catch(() => null),
        fetchJsonWithProgress(nativeFetch, 5).catch(() => null),
        fetchJsonWithProgress(nativeFetch, 6).catch(() => null),
        fetchJsonWithProgress(nativeFetch, 7).then((d) => { indexSociology(d); return d; }).catch(() => null),
      ]);
      void essayRaw; void gsRaw; void socRaw;
      if (optRaw) indexOptionals(optRaw, optSylRaw);

      store.phase = 'indexing';
      store.message = 'Indexing 117,000+ topper questions & syllabus topics…';
      const urlMeta = new Map<string, any>();
      const toppersList: any[] = [];
      const papersSet = new Set<string>();
      const yearsSet = new Set<number>();
      let totalCopies = 0;

      for (const [name, info] of Object.entries((copiesRaw?.toppers || {}) as Record<string, any>)) {
        const rawList = info.copies || [];
        totalCopies += rawList.length;
        if (info.year) yearsSet.add(info.year);
        const mapped = rawList.map((c: any) => {
          const paper = c[0] || '';
          const source = c[1] || '';
          const url = c[2] || '';
          if (paper) papersSet.add(paper);
          if (url && !urlMeta.has(url)) urlMeta.set(url, { topper: name, air: info.air || 0, year: info.year || 0, paper, source });
          return {
            paper,
            source,
            url,
            questionCount: Number(c[3]) || 0,
            linkOnly: Boolean(c[4]),
            isLegacyVision: isLegacyVision(url),
            isDrive: Boolean(extractDriveFileId(url)),
          };
        });
        toppersList.push({
          name,
          air: info.air || 0,
          year: info.year || 0,
          searchLower: `${name} air ${info.air || ''} ${info.year || ''} ${mapped.map((m: any) => `${m.paper} ${m.source}`).join(' ')}`.toLowerCase(),
          copies: mapped,
        });
      }
      toppersList.sort((a, b) => b.year - a.year || (a.air || 9999) - (b.air || 9999) || a.name.localeCompare(b.name));

      const syllabusNodes: any[] = [];
      for (const [pKey, pObj] of Object.entries((syllabusRaw?.papers || {}) as Record<string, any>)) {
        for (const n of pObj.nodes || []) {
          syllabusNodes.push({
            id: n.id,
            paper: pKey,
            title: n.t,
            label: `${pKey} · ${n.t}`,
            kw: (n.kw || []).map((k: string) => k.toLowerCase()).filter(Boolean),
          });
        }
      }

      const urls = questionsRaw?.u || [];
      const qs = questionsRaw?.q || [];
      const rows = questionsRaw?.r || [];
      store.totalRows = rows.length;
      const gMap = new Map<string, any>();
      const allRows: any[] = [];
      let driveUrls = 0;
      let legacyUrls = 0;
      let directPdfUrls = 0;
      for (const u of urls) {
        if (isLegacyVision(u)) legacyUrls++;
        else if (extractDriveFileId(u)) driveUrls++;
        else directPdfUrls++;
      }

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const url = urls[r[0]] || '';
        const text = qs[r[2]] || '';
        if (url && text) {
          const page = Number(r[1]) || 1;
          const meta = urlMeta.get(url) || { topper: 'Unknown', air: 0, year: 0, paper: '', source: '' };
          const qLower = text.toLowerCase();
          const legacy = isLegacyVision(url);
          const drive = Boolean(extractDriveFileId(url));
          allRows.push({
            url, page, text, qLower,
            searchLower: `${qLower} ${meta.topper.toLowerCase()} ${meta.source.toLowerCase()} ${meta.paper.toLowerCase()} air ${meta.air || ''}`,
            isLegacyVision: legacy, isDrive: drive, ...meta,
          });
          let bList = store.bookletQuestions.get(url);
          if (!bList) { bList = []; store.bookletQuestions.set(url, bList); }
          bList.push({ page, text });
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
        if (i > 0 && i % 30000 === 0) {
          store.indexedRows = i;
          await new Promise((res) => setTimeout(res, 0));
        }
      }
      for (const [, list] of store.bookletQuestions) list.sort((a: any, b: any) => a.page - b.page);
      const groups = [...gMap.values()]
        .map((g) => ({
          key: g.key, text: g.text, textLower: g.textLower, papers: [...g.papers],
          items: g.items.sort((a: any, b: any) => b.year - a.year || (a.air || 9999) - (b.air || 9999)),
          toppersLower: [...g.toppers].join(' '),
        }))
        .sort((a, b) => b.items.length - a.items.length);

      const paperOrder = ['GS1', 'GS2', 'GS3', 'GS4', 'Essay'];
      store.generated = copiesRaw?.generated || '';
      store.groups = groups;
      store.allRows = allRows;
      store.toppersList = toppersList;
      store.urlMeta = urlMeta;
      store.syllabusNodes = syllabusNodes;
      store.papers = [...papersSet].sort((a, b) => {
        const ia = paperOrder.indexOf(a); const ib = paperOrder.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
      });
      store.years = [...yearsSet].sort((a, b) => b - a);
      store.stats.questions = allRows.length;
      store.stats.groups = groups.length;
      store.stats.toppers = toppersList.length;
      store.stats.copies = totalCopies;
      store.stats.driveUrls = driveUrls;
      store.stats.legacyVisionUrls = legacyUrls;
      store.stats.directPdfUrls = directPdfUrls;
      store.stats.uniqueUrls = urls.length;
      store.indexedRows = allRows.length;
      store.modulesReady.toppers = true;
      store.phase = 'ready';
      store.message = 'Archive ready';
    } catch (err) {
      store.phase = 'error';
      store.error = err instanceof Error ? err.message : String(err);
      store.message = `Failed to load datasets: ${store.error}`;
    } finally {
      store.loadPromise = null;
    }
  })();
  return store.loadPromise;
}

export function installStaticFetchAdapter() {
  const nativeFetch = window.fetch.bind(window);
  void loadAllStatic(nativeFetch);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    let parsed: URL;
    try {
      parsed = new URL(rawUrl, window.location.href);
    } catch {
      return nativeFetch(input, init);
    }
    const p = parsed.pathname;
    const apiIdx = p.indexOf('/api/');
    if (apiIdx === -1) return nativeFetch(input, init);
    const route = p.slice(apiIdx);

    const readBody = () => {
      try {
        if (init?.body && typeof init.body === 'string') return JSON.parse(init.body);
      } catch { /* ignore */ }
      return {};
    };

    if (route === '/api/code.gs') {
      return nativeFetch('./Code.gs');
    }
    if (route === '/api/pdf-proxy-worker.js') {
      return nativeFetch('./pdf-proxy-worker.js');
    }
    if (route === '/api/status') {
      return jsonRes({
        phase: store.phase, message: store.message, elapsedMs: Date.now() - store.startedAt,
        indexedRows: store.indexedRows, totalRows: store.totalRows, overallPercent: computeOverallPercent(),
        files: store.files, modulesReady: store.modulesReady, error: store.error,
        exportsEnabled: false, ready: store.phase === 'ready',
      });
    }
    if (route === '/api/retry') {
      void loadAllStatic(nativeFetch);
      return jsonRes({ ok: true, phase: store.phase });
    }
    if (route === '/api/meta') {
      if (!store.modulesReady.toppers) return jsonRes({ ready: false }, 202);
      return jsonRes({
        generated: store.generated, stats: store.stats, papers: store.papers,
        years: store.years, syllabusNodes: store.syllabusNodes.map((n: any) => ({ id: n.id, paper: n.paper, label: n.label, title: n.title })),
        hosts: store.hosts,
      });
    }
    if (route === '/api/booklet') {
      const targetUrl = parsed.searchParams.get('url') || '';
      const meta = store.urlMeta.get(targetUrl) || { topper: 'Unknown', air: 0, year: 0, paper: '', source: '' };
      return jsonRes({ url: targetUrl, resolvedUrl: targetUrl, ...meta, questions: store.bookletQuestions.get(targetUrl) || [] });
    }
    if (route === '/api/search') {
      if (!store.modulesReady.toppers) return jsonRes({ ready: false }, 202);
      const body = readBody();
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
      const getCopyStatus = (u: string) =>
        brokenSet.has(u) ? 'broken' : doneSet.has(u) ? 'done' : reviewSet.has(u) ? 'review' : naSet.has(u) ? 'na' : '';
      const getAnswerStatus = (u: string, pg: number) => {
        if (brokenSet.has(u)) return 'broken';
        if (hasKeyArrays) {
          const ak = `ans:${u}#p${pg}`;
          return doneKeySet.has(ak) ? 'done' : reviewKeySet.has(ak) ? 'review' : naKeySet.has(ak) ? 'na' : '';
        }
        return getCopyStatus(u);
      };
      const kws = topicId ? (store.syllabusNodes.find((n: any) => n.id === topicId)?.kw || null) : null;

      if (mode === 'compare') {
        const minCount = Number(extra) || 1;
        const hits = store.groups.filter((g: any) => {
          if (g.items.length < minCount) return false;
          if (paper && !g.papers.includes(paper)) return false;
          if (kws && !matchesTopicKw(g.textLower, kws)) return false;
          if (statusFilter && !g.items.some((it: any) => { const st = getAnswerStatus(it.url, it.page); return statusFilter === 'pending' ? !st : st === statusFilter; })) return false;
          if (q && !g.textLower.includes(q) && !g.toppersLower.includes(q)) return false;
          return true;
        });
        const total = hits.length; const totalPages = Math.max(1, Math.ceil(total / limit));
        if (page > totalPages) page = totalPages;
        return jsonRes({ mode, total, page, limit, totalPages, groups: hits.slice((page - 1) * limit, page * limit) });
      }
      if (mode === 'allq') {
        const yearNum = extra ? Number(extra) : 0;
        const hits = store.allRows.filter((r: any) => {
          if (paper && r.paper !== paper) return false;
          if (yearNum && r.year !== yearNum) return false;
          if (kws && !matchesTopicKw(r.qLower, kws)) return false;
          if (statusFilter) { const st = getAnswerStatus(r.url, r.page); if (statusFilter === 'pending' ? Boolean(st) : st !== statusFilter) return false; }
          if (q && !r.searchLower.includes(q)) return false;
          return true;
        });
        const total = hits.length; const totalPages = Math.max(1, Math.ceil(total / limit));
        if (page > totalPages) page = totalPages;
        return jsonRes({ mode, total, page, limit, totalPages, rows: hits.slice((page - 1) * limit, page * limit) });
      }
      const yearNum = extra ? Number(extra) : 0;
      const hits: any[] = [];
      for (const t of store.toppersList) {
        if (yearNum && t.year !== yearNum) continue;
        if (q && !t.searchLower.includes(q)) continue;
        const fCopies = t.copies.filter((c: any) => {
          if (paper && c.paper !== paper) return false;
          if (statusFilter) { const st = getCopyStatus(c.url); if (statusFilter === 'pending' ? Boolean(st) : st !== statusFilter) return false; }
          return true;
        });
        if (fCopies.length) hits.push({ name: t.name, air: t.air, year: t.year, copies: fCopies });
      }
      const total = hits.length; const totalPages = Math.max(1, Math.ceil(total / limit));
      if (page > totalPages) page = totalPages;
      return jsonRes({ mode, total, page, limit, totalPages, toppers: hits.slice((page - 1) * limit, page * limit) });
    }
    if (route === '/api/gs/meta') {
      if (!store.modulesReady.gs) return jsonRes({ ready: false }, 202);
      return jsonRes({
        totalQuestions: store.gsQuestions.length, totalPyqs: store.gsPyqs.length, totalFiles: store.gsFileCount,
        papers: store.gsPapers, subjects: store.gsSubjects, years: store.gsYears,
      });
    }
    if (route === '/api/gs/search') {
      if (!store.modulesReady.gs) return jsonRes({ ready: false }, 202);
      const { tab = 'questions', q = '', paper = '', subject = '', year = '', page = 1, limit = 30 } = readBody();
      const ql = String(q).trim().toLowerCase();
      const lim = Math.max(10, Math.min(80, Number(limit) || 30));
      let pg = Math.max(1, Number(page) || 1);
      if (tab === 'pyqs') {
        const yNum = Number(year) || 0;
        const hits = store.gsPyqs.filter((it: any) => (!paper || it.paper === paper) && (!subject || it.topic === subject) && (!yNum || it.year === yNum) && (!ql || it.searchLower.includes(ql)));
        const total = hits.length; const totalPages = Math.max(1, Math.ceil(total / lim)); if (pg > totalPages) pg = totalPages;
        return jsonRes({ tab, total, page: pg, totalPages, pyqs: hits.slice((pg - 1) * lim, pg * lim) });
      }
      const hits = store.gsQuestions.filter((it: any) => (!paper || it.paper === paper) && (!subject || it.subject === subject) && (!ql || it.searchLower.includes(ql)));
      const total = hits.length; const totalPages = Math.max(1, Math.ceil(total / lim)); if (pg > totalPages) pg = totalPages;
      return jsonRes({ tab, total, page: pg, totalPages, items: hits.slice((pg - 1) * lim, pg * lim) });
    }
    if (route === '/api/essay') {
      if (!store.modulesReady.essay || !store.essayData) return jsonRes({ ready: false }, 202);
      return jsonRes(store.essayData);
    }
    if (route === '/api/optionals/meta') {
      if (!store.modulesReady.optionals) return jsonRes({ ready: false }, 202);
      return jsonRes({
        totalBooklets: store.optionalBooklets.length, totalQuestions: store.optionalQuestions.length,
        subjects: store.optionalSubjects, years: store.optionalYears, taxonomy: store.optionalTaxonomy,
      });
    }
    if (route === '/api/optionals/search') {
      if (!store.modulesReady.optionals) return jsonRes({ ready: false }, 202);
      const { mode = 'questions', q = '', subject = '', paper = '', subTheme = '', topic = '', year = '', page = 1, limit = 24 } = readBody();
      const ql = String(q).trim().toLowerCase();
      const subjF = String(subject).trim(); const paperF = String(paper).trim(); const subF = String(subTheme).trim();
      const topicF = String(topic).trim().toLowerCase(); const yNum = Number(year) || 0;
      const lim = Math.max(10, Math.min(80, Number(limit) || 24));
      let pg = Math.max(1, Number(page) || 1);
      if (mode === 'questions') {
        const hits = store.optionalQuestions.filter((it: any) =>
          (!subjF || it.subject === subjF) && (!paperF || it.paper === paperF) && (!subF || it.subTheme === subF) &&
          (!topicF || it.searchLower.includes(topicF) || it.topic.toLowerCase() === topicF) &&
          (!yNum || it.year === yNum) && (!ql || it.searchLower.includes(ql)));
        const total = hits.length; const totalPages = Math.max(1, Math.ceil(total / lim)); if (pg > totalPages) pg = totalPages;
        return jsonRes({ mode: 'questions', total, page: pg, totalPages, questions: hits.slice((pg - 1) * lim, pg * lim) });
      }
      const hits = store.optionalBooklets.filter((it: any) =>
        (!subjF || it.subject === subjF) && (!paperF || it.themes.includes(paperF)) && (!subF || it.subThemes.includes(subF)) &&
        (!topicF || it.searchLower.includes(topicF)) && (!yNum || it.year === yNum) && (!ql || it.searchLower.includes(ql)));
      const total = hits.length; const totalPages = Math.max(1, Math.ceil(total / lim)); if (pg > totalPages) pg = totalPages;
      return jsonRes({ mode: 'booklets', total, page: pg, totalPages, items: hits.slice((pg - 1) * lim, pg * lim) });
    }
    if (route === '/api/sociology/meta') {
      if (!store.modulesReady.sociology) return jsonRes({ ready: false }, 202);
      return jsonRes({
        totalQuestions: store.socQuestions.length, totalFiles: store.socFiles.length, totalPageIndex: store.socPageIndexCount,
        files: store.socFiles, papers: store.socPapers, themes: store.socThemes, thinkers: store.socThinkers, taxonomy: store.socTaxonomy,
      });
    }
    if (route === '/api/sociology/search') {
      if (!store.modulesReady.sociology) return jsonRes({ ready: false }, 202);
      const { q = '', paper = '', theme = '', subTheme = '', topic = '', thinker = '', fileIdx = '', page = 1, limit = 30 } = readBody();
      const ql = String(q).trim().toLowerCase();
      const paperF = String(paper).trim(); const themeF = String(theme).trim().toLowerCase();
      const subF = String(subTheme).trim().toLowerCase(); const topicF = String(topic).trim().toLowerCase();
      const thinkerF = String(thinker).trim().toLowerCase();
      const fFilter = fileIdx !== '' && fileIdx !== undefined ? Number(fileIdx) : -1;
      const lim = Math.max(10, Math.min(80, Number(limit) || 30));
      let pg = Math.max(1, Number(page) || 1);
      const hits = store.socQuestions.filter((it: any) =>
        (fFilter < 0 || it.fileIdx === fFilter) && (!paperF || it.paper === paperF) &&
        (!themeF || it.theme.toLowerCase() === themeF) && (!subF || it.subTheme.toLowerCase() === subF) &&
        (!topicF || it.subTopic.toLowerCase() === topicF || it.searchLower.includes(topicF)) &&
        (!thinkerF || it.thinkers.some((t: string) => t.toLowerCase() === thinkerF) || it.searchLower.includes(thinkerF)) &&
        (!ql || it.searchLower.includes(ql)));
      const total = hits.length; const totalPages = Math.max(1, Math.ceil(total / lim)); if (pg > totalPages) pg = totalPages;
      return jsonRes({ total, page: pg, totalPages, items: hits.slice((pg - 1) * lim, pg * lim) });
    }
    if (route === '/api/practice/subjects') {
      if (!store.modulesReady.gs && !store.modulesReady.toppers) return jsonRes({ ready: false }, 202);
      const counts = new Map<string, { name: string; paper: string; count: number }>();
      for (const q of store.gsQuestions) {
        if (!q.subject) continue;
        const k = `${q.paper}|${q.subject}`;
        const ex = counts.get(k);
        if (ex) ex.count++; else counts.set(k, { name: q.subject, paper: q.paper, count: 1 });
      }
      return jsonRes({
        papers: store.gsPapers.length ? store.gsPapers : ['GS1', 'GS2', 'GS3', 'GS4'],
        subjects: [...counts.values()].sort((a, b) => b.count - a.count),
        pyqYears: store.gsYears,
        essayCount: store.essayData?.essays?.length || 0,
        sociologyCount: store.socQuestions.length,
      });
    }
    if (route === '/api/practice/generate') {
      if (!store.modulesReady.gs && !store.modulesReady.toppers) return jsonRes({ ready: false }, 202);
      const body = readBody();
      const testType = String(body.testType || 'half');
      const paper = String(body.paper || '').trim();
      const subject = String(body.subject || '').trim();
      const topicId = String(body.topicId || '').trim();
      const yearNum = Number(body.year) || 0;
      const kw = String(body.q || '').trim().toLowerCase();
      const defaultCount = testType === 'full' ? 20 : testType === 'essay' ? 2 : testType === 'brainstorm' ? 8 : 10;
      const desiredCount = Math.max(1, Math.min(25, Number(body.count) || defaultCount));
      const shuffle = <T,>(arr: T[]): T[] => {
        const c = [...arr];
        for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
        return c;
      };
      let output: any[] = [];
      let title = 'Practice Mock';
      if (testType === 'essay' && store.essayData) {
        const pool = store.essayData.essays.filter((e: any) => !kw || `${e.title} ${e.question}`.toLowerCase().includes(kw));
        output = shuffle(pool).slice(0, desiredCount).map((e: any) => ({
          id: `essay:${e.id}`, text: e.question || e.title, paper: 'Essay', subject: 'Essay', marks: 125,
          source: e.title, url: e.hwUrl || e.tyUrl || undefined, page: 1,
          isDrive: Boolean(extractDriveFileId(e.hwUrl || e.tyUrl || '')), isLegacyVision: false,
        }));
        title = `Essay Practice Set (${output.length})`;
      } else if (testType === 'pyq' && store.gsPyqs.length) {
        const pool = store.gsPyqs.filter((it: any) => (!paper || it.paper === paper) && (!subject || it.topic === subject) && (!yearNum || it.year === yearNum) && (!kw || it.searchLower.includes(kw)) && it.question.length > 25);
        const picked = shuffle(pool).slice(0, desiredCount); const half = Math.ceil(picked.length / 2);
        output = picked.map((it: any, idx: number) => ({
          id: `pyq:${it.year}:${it.paper}:${idx}`, text: it.question, paper: it.paper, subject: it.topic || it.paper,
          marks: idx < half ? 10 : 15, year: it.year || undefined, source: `UPSC PYQ${it.year ? ` ${it.year}` : ''}`,
        }));
        title = `Mains PYQ Set${paper ? ` · ${paper}` : ''}${yearNum ? ` · ${yearNum}` : ''}`;
      } else {
        const node = topicId ? store.syllabusNodes.find((n: any) => n.id === topicId) : null;
        const pool = store.gsQuestions.filter((it: any) => {
          if (node) return it.paper === node.paper && (!node.kw.length || matchesTopicKw(it.searchLower, node.kw));
          if (paper && it.paper !== paper) return false;
          if (subject && it.subject !== subject) return false;
          if (kw && !it.searchLower.includes(kw)) return false;
          return it.question.length > 30;
        });
        const basePool = pool.length ? pool : store.gsQuestions.filter((it: any) => it.question.length > 30);
        const livePool = basePool.filter((it: any) => !it.isLegacyVision);
        const picked = shuffle(livePool.length >= desiredCount ? livePool : basePool).slice(0, desiredCount);
        const half = Math.ceil(picked.length / 2);
        output = picked.map((it: any, idx: number) => ({
          id: `gs:${it.id}`, text: it.question, paper: it.paper, subject: it.subject || it.paper, marks: idx < half ? 10 : 15,
          source: it.fileName, excerpt: it.excerpt || undefined, url: it.url || undefined, page: it.page || 1,
          isDrive: it.isDrive, isLegacyVision: it.isLegacyVision,
        }));
        title = node ? `Topic Drill · ${node.paper}` : testType === 'full' ? `Full-Length Mock${paper ? ` · ${paper}` : ' · GS'}` : testType === 'brainstorm' ? `Rapid Brainstorm Sprint${paper ? ` · ${paper}` : ''}` : `Half-Length Mock${paper ? ` · ${paper}` : ' · GS'}`;
      }
      output.sort((a, b) => a.marks - b.marks);
      return jsonRes({ title, testType, count: output.length, questions: output });
    }
    return jsonRes({ error: 'Not available in static GitHub Pages mode' }, 404);
  };
}
