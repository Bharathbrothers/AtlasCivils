/**
 * Prepares dist-gh/ for GitHub Pages deployment inside CI (or locally).
 * Adds .nojekyll, legacy redirect shims, Code.gs, pdf-proxy-worker.js,
 * prelims/index.html, and all 8 JSON datasets (with VisionIAS links resolved).
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildCodeGs } from '../server/codeGsTemplate.ts';
import { buildCloudflarePdfProxyWorker } from '../server/pdfProxyWorkerTemplate.ts';
import {
  initVisionResolver,
  refreshVisionTacLive,
  rewriteJsonVisionUrls,
} from '../server/visionResolver.ts';

const ROOT_DIR = path.resolve(process.cwd());
const DIST_GH = path.resolve(ROOT_DIR, 'dist-gh');
const CACHE_DATA_DIR = path.resolve(ROOT_DIR, '.cache', 'beprep-data');
const LOCAL_DATA_DIR = path.resolve(ROOT_DIR, 'data');
const LOCAL_PRELIMS_FILE = path.resolve(ROOT_DIR, 'prelims', 'index.html');

const DATA_FILES = [
  'topperscopy-copies.json',
  'topperscopy-syllabus.json',
  'topperscopy-questions.json',
  'essay-sheet-data.json',
  'gs-data.json',
  'topperscopy-optionals.json',
  'topperscopy-syllabus-optionals.json',
  'sociology-excel-data.json',
];

const UPSTREAM_BASES = [
  'https://raw.githubusercontent.com/Bharathbrothers/BePrep/main/V2/',
  'https://bharathbrothers.github.io/BePrep/V2/',
];

function buildRedirectShim(defaultView: string): string {
  return `<!doctype html>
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
}

function readAllowedPdfHosts(): string[] {
  const serverSource = fs.readFileSync(path.join(ROOT_DIR, 'server.ts'), 'utf8');
  const match = serverSource.match(/const ALLOWED_PDF_HOSTS = new Set\(\[([\s\S]*?)\]\);/);
  if (!match) {
    throw new Error('Could not read ALLOWED_PDF_HOSTS from server.ts');
  }
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

async function fetchTextWithFallback(relPath: string, timeoutMs = 30000): Promise<string> {
  let lastErr: unknown;
  for (const base of UPSTREAM_BASES) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      console.log(`Fetching ${base}${relPath} ...`);
      const res = await fetch(`${base}${relPath}`, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${base}${relPath}`);
      return await res.text();
    } catch (err) {
      lastErr = err;
      console.warn(
        `Fallback after error for ${base}${relPath}:`,
        err instanceof Error ? err.message : String(err),
      );
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
        timer.unref?.();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function rebrandStaticText(text: string): string {
  return text
    .replaceAll('BharatPrep Open', 'CivilsAtlas')
    .replaceAll('BharatPrep', 'CivilsAtlas');
}

async function main() {
  if (!fs.existsSync(path.join(DIST_GH, 'index.html'))) {
    throw new Error('dist-gh/index.html missing — run "npm run build:gh" first.');
  }

  // Never ship private uploaded screenshots in dist-gh
  const leakedDir = path.join(DIST_GH, 'assets', 'aistudio');
  if (fs.existsSync(leakedDir)) {
    fs.rmSync(leakedDir, { recursive: true, force: true });
  }

  // 1. GitHub Pages essentials + legacy redirect shims
  fs.writeFileSync(path.join(DIST_GH, '.nojekyll'), '');
  fs.writeFileSync(path.join(DIST_GH, '404.html'), buildRedirectShim('home'));
  for (const page of ['toppers', 'gs', 'essay', 'optionals', 'sociology']) {
    fs.writeFileSync(path.join(DIST_GH, `${page}.html`), buildRedirectShim(page));
  }

  // 2. Sync & optional proxy scripts served directly from ./Code.gs and ./pdf-proxy-worker.js
  fs.writeFileSync(path.join(DIST_GH, 'Code.gs'), buildCodeGs());
  fs.writeFileSync(
    path.join(DIST_GH, 'pdf-proxy-worker.js'),
    buildCloudflarePdfProxyWorker(readAllowedPdfHosts()),
  );

  // 3. Init VisionIAS resolver (refresh live catalog best-effort with strict 8s cap)
  initVisionResolver();
  try {
    console.log('Refreshing live VisionIAS catalog (8s timeout)...');
    const added = await withTimeout(refreshVisionTacLive(), 8000, 'VisionIAS catalog refresh');
    console.log(`VisionIAS resolver ready (${added} live catalog entries refreshed).`);
  } catch (err) {
    console.warn('VisionIAS live refresh skipped:', err instanceof Error ? err.message : String(err));
  }

  // 4. Populate dist-gh/data/*.json (prefer repo data/, then .cache/, then upstream)
  const outDataDir = path.join(DIST_GH, 'data');
  fs.mkdirSync(outDataDir, { recursive: true });
  for (const fileName of DATA_FILES) {
    let content: string;
    const localPath = path.join(LOCAL_DATA_DIR, fileName);
    const cachePath = path.join(CACHE_DATA_DIR, fileName);
    if (fs.existsSync(localPath)) {
      content = fs.readFileSync(localPath, 'utf8');
      console.log(`data/${fileName} <- repo data/`);
    } else if (fs.existsSync(cachePath)) {
      content = fs.readFileSync(cachePath, 'utf8');
      console.log(`data/${fileName} <- local cache`);
    } else {
      content = await fetchTextWithFallback(`data/${fileName}`);
      console.log(`data/${fileName} <- upstream`);
    }
    const finalText = fileName.includes('topperscopy-') ? rewriteJsonVisionUrls(content) : content;
    fs.writeFileSync(path.join(outDataDir, fileName), finalText);
  }

  // 5. Populate dist-gh/prelims/index.html
  const outPrelimsDir = path.join(DIST_GH, 'prelims');
  fs.mkdirSync(outPrelimsDir, { recursive: true });
  const prelimsHtml = fs.existsSync(LOCAL_PRELIMS_FILE)
    ? fs.readFileSync(LOCAL_PRELIMS_FILE, 'utf8')
    : await fetchTextWithFallback('prelims/index.html');
  fs.writeFileSync(path.join(outPrelimsDir, 'index.html'), rebrandStaticText(prelimsHtml));
  console.log('dist-gh prepared successfully.');
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Failed to prepare dist-gh:', err);
    process.exit(1);
  });
