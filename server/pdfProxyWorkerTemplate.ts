/**
 * Generates the single-file Cloudflare Worker PDF proxy (pdf-proxy-worker.js)
 * and the minimal GitHub Pages patch instructions (PATCH_README.md).
 */

export function buildCloudflarePdfProxyWorker(allowedHosts: string[]): string {
  const hostsLiteral = JSON.stringify(Array.from(new Set(allowedHosts)).sort(), null, 2);

  return `/**
 * CivilsAtlas — Optional Free Exact-Page PDF Proxy (Cloudflare Worker)
 * --------------------------------------------------------------------
 * Why this exists:
 *   Publisher sites (ForumIAS, NextIAS, VisionIAS, Vajiram, etc.) and Google
 *   Drive block browsers from streaming PDFs across origins (CORS) on static
 *   hosts like GitHub Pages. Deploying this single-file Worker on Cloudflare's
 *   free tier (100,000 requests/day) enables TRUE exact-page PDF.js viewing
 *   for BOTH publisher PDFs AND Google Drive answer booklets on GitHub Pages.
 *
 * 60-Second Setup (Free, No Card, No Terminal / No File Upload):
 *   IMPORTANT: Do NOT upload this .js file into "Upload static assets" or
 *   "Pages Direct Upload" — Cloudflare rejects .js files there. Paste the
 *   code inside the Worker editor instead:
 *   1. Sign in at https://dash.cloudflare.com/
 *   2. Go to Workers & Pages -> Create
 *   3. Choose "Start with Hello World!" (NOT Upload static files) -> Deploy
 *   4. On the next screen, click "Edit code" (top right)
 *   5. Select all starter code, delete it, paste THIS ENTIRE file,
 *      and click "Deploy" (top right).
 *   6. Copy your Worker URL (looks like: https://your-name.your-sub.workers.dev)
 *   7. Open your CivilsAtlas GitHub Pages site -> Menu -> Save & Sync Progress
 *      -> paste the Worker URL into "Exact-Page PDF Proxy" -> Save Proxy URL.
 *
 * Security:
 *   - Strict hostname allowlist (no open proxy / SSRF).
 *   - Allows only https: / http: targets and re-validates redirects.
 *   - Zero cookies, zero API keys, zero data stored.
 *   - Optional: set ALLOWED_ORIGIN below to "https://YOURUSER.github.io" to
 *     restrict usage strictly to your own GitHub Pages site.
 */

const ALLOWED_ORIGIN = '*'; // Optional: change to 'https://bharathbrothers.github.io'

const ALLOWED_PDF_HOSTS = new Set(${hostsLiteral});

function isAllowedHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  if (ALLOWED_PDF_HOSTS.has(h)) return true;
  if (h.endsWith('.googleusercontent.com')) return true;
  return false;
}

function corsHeaders(extra) {
  return Object.assign(
    {
      'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Range, If-Range, Content-Type',
      'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Type',
    },
    extra || {},
  );
}

function jsonError(status, error, message) {
  return new Response(JSON.stringify({ error, message }), {
    status,
    headers: corsHeaders({ 'Content-Type': 'application/json; charset=utf-8' }),
  });
}

function extractDriveFileId(rawUrl) {
  const m =
    rawUrl.match(/drive\\.google\\.com\\/file\\/d\\/([^/?#]+)/i) ||
    rawUrl.match(/drive\\.google\\.com\\/open\\?id=([^&#]+)/i) ||
    rawUrl.match(/drive\\.google\\.com\\/uc\\?(?:.*&)?id=([^&#]+)/i);
  return m ? decodeURIComponent(m[1]) : null;
}

async function resolveDriveFetch(fileId, rangeHeader, userAgent) {
  const baseHeaders = { 'User-Agent': userAgent };
  if (rangeHeader) baseHeaders['Range'] = rangeHeader;

  const directUrl = 'https://drive.usercontent.google.com/download?id=' + encodeURIComponent(fileId) + '&export=download&confirm=t';
  let resp = await fetch(directUrl, { headers: baseHeaders, redirect: 'follow' });
  // Preserve genuine HTTP errors (e.g., 404 deleted/unshared Drive file, 403 denied)
  if (!resp.ok && resp.status !== 206) {
    return resp;
  }
  const ct = (resp.headers.get('content-type') || '').toLowerCase();

  if (ct.includes('text/html')) {
    const html = await resp.text();
    const uuidMatch = html.match(/name="uuid"\\s+value="([^"]+)"/i);
    if (uuidMatch) {
      const retryUrl = directUrl + '&uuid=' + encodeURIComponent(uuidMatch[1]);
      resp = await fetch(retryUrl, { headers: baseHeaders, redirect: 'follow' });
    } else if (/does not exist|not found/i.test(html)) {
      return new Response(html, { status: 404, headers: { 'Content-Type': 'text/html' } });
    } else if (/ServiceLogin|Request access|You need access/i.test(html)) {
      return new Response(html, { status: 403, headers: { 'Content-Type': 'text/html' } });
    } else {
      return new Response(html, { status: 422, headers: { 'Content-Type': 'text/html' } });
    }
  }
  return resp;
}

async function fetchValidated(rawTarget, rangeHeader, method) {
  let parsed;
  try {
    parsed = new URL(rawTarget);
  } catch {
    return jsonError(400, 'invalid_url', 'Invalid PDF URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return jsonError(400, 'invalid_protocol', 'Only HTTP/HTTPS URLs are allowed.');
  }
  if (!isAllowedHost(parsed.hostname)) {
    return jsonError(403, 'host_not_allowed', 'Host ' + parsed.hostname + ' is not on the allowlist.');
  }

  const userAgent = 'Mozilla/5.0 (compatible; CivilsAtlas-PdfProxy/1.0)';
  const driveId = extractDriveFileId(parsed.href);
  const isVision = /(^|\\.)visionias\\.in$/i.test(parsed.hostname);

  const reqHeaders = { 'User-Agent': userAgent };
  if (isVision) reqHeaders['Referer'] = 'https://visionias.in/resources/toppers-answer-copy/';
  if (rangeHeader) reqHeaders['Range'] = rangeHeader;

  const upstream = driveId
    ? await resolveDriveFetch(driveId, rangeHeader, userAgent)
    : await fetch(parsed.href, { method: method === 'HEAD' ? 'HEAD' : 'GET', headers: reqHeaders, redirect: 'follow' });

  if (upstream.url) {
    try {
      const finalParsed = new URL(upstream.url);
      if ((finalParsed.protocol !== 'https:' && finalParsed.protocol !== 'http:') || !isAllowedHost(finalParsed.hostname)) {
        return jsonError(403, 'redirect_blocked', 'PDF redirected to a host outside the allowlist.');
      }
    } catch {
      return jsonError(403, 'redirect_blocked', 'Invalid redirect destination.');
    }
  }

  if (!upstream.ok && upstream.status !== 206) {
    if (upstream.status === 404) {
      return jsonError(404, 'upstream_404', 'This file no longer exists or was removed by its owner (HTTP 404).');
    }
    if (upstream.status === 403 || upstream.status === 401) {
      return jsonError(403, 'upstream_' + upstream.status, 'Access to this file is blocked or restricted (HTTP ' + upstream.status + ').');
    }
    if (upstream.status === 422) {
      return jsonError(422, 'not_pdf', 'Upstream returned an HTML page instead of a PDF file.');
    }
    return jsonError(502, 'upstream_' + upstream.status, 'Upstream returned HTTP ' + upstream.status);
  }

  const ct = (upstream.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    return jsonError(422, 'not_pdf', 'Upstream returned an HTML page instead of a PDF file.');
  }

  const outHeaders = corsHeaders({
    'Content-Type': 'application/pdf',
    'Accept-Ranges': upstream.headers.get('accept-ranges') || 'bytes',
    'Cache-Control': 'public, max-age=3600',
  });
  const cl = upstream.headers.get('content-length');
  if (cl) outHeaders['Content-Length'] = cl;
  const cr = upstream.headers.get('content-range');
  if (cr) outHeaders['Content-Range'] = cr;

  return new Response(method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonError(405, 'method_not_allowed', 'Only GET, HEAD, and OPTIONS are allowed.');
    }

    const reqUrl = new URL(request.url);
    if (reqUrl.pathname === '/health' || reqUrl.pathname === '/') {
      const target = reqUrl.searchParams.get('url');
      if (!target) {
        return new Response(JSON.stringify({ ok: true, service: 'CivilsAtlas PDF Proxy' }), {
          status: 200,
          headers: corsHeaders({ 'Content-Type': 'application/json; charset=utf-8' }),
        });
      }
    }

    const target = reqUrl.searchParams.get('url') || '';
    if (!target) {
      return jsonError(400, 'missing_url', 'Pass ?url=<encoded-pdf-url>.');
    }

    try {
      return await fetchValidated(target, request.headers.get('Range'), request.method);
    } catch (err) {
      return jsonError(502, 'proxy_error', 'Failed to fetch PDF: ' + String(err && err.message ? err.message : err));
    }
  },
};
`;
}

export function buildGhPatchReadmeMd(): string {
  return `# CivilsAtlas — GitHub Pages Patch Pack (Only Changed Files)

You **do NOT need to re-upload the \`data/\` folder** (~27 MB) or \`prelims/\` folder.

Replace **only** these files in the root of your \`Bharathbrothers/CivilsAtlas\` repository:

1. **\`index.html\`**
2. **\`assets/\`** *(delete old files inside \`assets/\` on GitHub first, then upload the new \`assets/\` folder from this zip)*
3. **\`gs.html\`** *(fixes the old Sociology/GS page shown at \`gs.html#sociology\`)*
4. **\`toppers.html\`**, **\`essay.html\`**, **\`optionals.html\`**, **\`sociology.html\`**, **\`404.html\`** *(legacy URL redirect shims)*
5. **\`.nojekyll\`** *(prevents GitHub Pages from ignoring assets)*
6. **\`Code.gs\`** *(fixed Google Sheets sync script — creates Dashboard, MarkedItems, MockHistory, BrainstormNotes, StudyQueue, GSBankProgress, and SyncChunks tabs; paste into Extensions → Apps Script and redeploy as a new version!)*
7. **\`pdf-proxy-worker.js\`** *(optional Cloudflare Worker for exact-page PDF & Google Drive streaming; preserves real 404/403 status codes)*

After uploading and committing:
- Wait ~1–2 minutes for GitHub Pages to finish deploying.
- Hard-refresh your browser (\`Ctrl+Shift+R\`, or clear site cache on Android Chrome).
- Open **Menu → Progress Dashboard** (\`#progress\`) to view your live completion status from browser storage, JSON backup, or Google Sheets!

## Exact-Page PDF & Google Drive Workaround

- **Built-in (zero setup):** Open any answer booklet on GitHub Pages to use one-tap **Copy p.N**, **Copy Phrase** (for Find-in-page), **Open p.N**, **Download PDF** (for Drive), **Google Docs Viewer**, or **Try Inline Frame**.
- **True exact-page PDF.js streaming (optional, free):** Create a Cloudflare Worker using **Start with Hello World!** (do *not* drag/upload the \`.js\` file into the static uploader), click **Edit code**, paste the contents of \`pdf-proxy-worker.js\`, click **Deploy**, then paste your Worker URL into **Menu → Save & Sync Progress → Exact-Page PDF Proxy**. Both publisher PDFs (ForumIAS, NextIAS, VisionIAS) and Google Drive booklets will then stream directly to the exact answer page inside CivilsAtlas!
`;
}
