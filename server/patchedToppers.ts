/**
 * Generates a patched, zero-build standalone toppers.html file suitable for
 * committing directly to https://github.com/Bharathbrothers/BePrep/tree/main/V2/toppers.html
 *
 * Key fixes over the original V2/toppers.html:
 * 1. Parallel fetching (Promise.all) of copies, syllabus, and questions JSON
 *    instead of a sequential 14.6 MB waterfall.
 * 2. Real loading spinner, overall progress bar, and per-file MB/status rows
 *    that handle missing/gzip Content-Length cleanly without stalling silently
 *    or displaying >100% progress.
 * 3. Non-blocking chunked indexing with live progress updates.
 * 4. Exact-page PDF rendering via PDF.js for CORS-enabled publisher PDFs,
 *    with Prev/Next page navigation, direct page input, zoom, and loading progress.
 * 5. Clear handling for Google Drive (which ignores #page=N in /preview iframes),
 *    X-Frame-Options: SAMEORIGIN hosts (e.g. ForumIAS), and legacy 403 VisionIAS URLs.
 */
export function buildPatchedToppersHtml(): string {
  return `<!doctype html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Topper Copies &amp; Questions — CivilsAtlas</title>
  <meta name="description" content="Search 117,288 extracted UPSC topper questions across 1,951 toppers and 11,157 booklets. Open exact answer pages inside PDF booklets with live loading progress.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=IBM+Plex+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-canvas: #f5f3ee;
      --bg-surface: #fdfcfa;
      --bg-subtle: #ebe7de;
      --text-primary: #181b21;
      --text-secondary: #4a5160;
      --text-muted: #687080;
      --border-hairline: #dfd9cc;
      --border-strong: #c7bfae;
      --accent: #1c3f87;
      --accent-hover: #15316b;
      --accent-soft: #e6ecf8;
      --accent-fg: #ffffff;
      --done: #157347;
      --done-soft: #e7f4ed;
      --done-border: #a7d5bc;
      --review: #a14a07;
      --review-soft: #fbf2e4;
      --review-border: #e5c48c;
      --danger: #b42318;
      --danger-soft: #fef3f2;
      --radius: 8px;
      --shadow-pop: 0 12px 32px rgba(24, 27, 33, 0.16);
      --font-sans: "Plus Jakarta Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --font-display: "Fraunces", Georgia, "Times New Roman", serif;
      --font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    html[data-theme="dark"] {
      --bg-canvas: #0e1116;
      --bg-surface: #151922;
      --bg-subtle: #1e2430;
      --text-primary: #edf0f5;
      --text-secondary: #c0c7d4;
      --text-muted: #8b95a7;
      --border-hairline: #28303d;
      --border-strong: #394456;
      --accent: #6ea2ff;
      --accent-hover: #8cb6ff;
      --accent-soft: #1a2842;
      --accent-fg: #0b1220;
      --done: #56d38b;
      --done-soft: #12291d;
      --done-border: #28573d;
      --review: #f5b342;
      --review-soft: #2e2412;
      --review-border: #5e4720;
      --danger: #f97066;
      --danger-soft: #2c1614;
      --shadow-pop: 0 14px 36px rgba(0, 0, 0, 0.45);
    }
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; width: 100%; max-width: 100%; overflow-x: hidden;
      background: var(--bg-canvas); color: var(--text-primary);
      font-family: var(--font-sans); font-size: 16px; line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; }
    .site-header {
      position: sticky; top: 0; z-index: 40;
      background: var(--bg-surface); border-bottom: 1px solid var(--border-hairline);
    }
    .header-inner {
      max-width: 1360px; margin: 0 auto;
      padding: 0.65rem clamp(0.75rem, 2.5vw, 1.5rem);
      display: flex; align-items: center; justify-content: space-between; gap: 1rem;
    }
    .brand-name {
      text-decoration: none; color: var(--text-primary); white-space: nowrap; flex-shrink: 0;
      font-family: var(--font-display); font-size: clamp(1.05rem, 1.8vw, 1.25rem); font-weight: 600; letter-spacing: -0.02em;
    }
    .primary-nav { display: flex; align-items: center; gap: 1.2rem; }
    .mobile-nav {
      display: none; align-items: center; gap: 0.85rem;
      padding: 0.45rem clamp(0.75rem, 2.5vw, 1.5rem);
      border-top: 1px solid var(--border-hairline); overflow-x: auto;
    }
    .nav-link {
      text-decoration: none; color: var(--text-secondary);
      font: 500 0.85rem/1.2 var(--font-sans); white-space: nowrap; flex-shrink: 0;
      padding-bottom: 2px; border-bottom: 2px solid transparent;
    }
    .nav-link:hover { color: var(--text-primary); }
    .nav-link.is-active { color: var(--accent); border-bottom-color: var(--accent); font-weight: 600; }
    .header-actions { display: flex; align-items: center; gap: 0.45rem; flex-shrink: 0; }
    .btn {
      appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem;
      min-height: 2.15rem; padding: 0.35rem 0.78rem;
      background: var(--bg-surface); color: var(--text-primary);
      border: 1px solid var(--border-hairline); border-radius: 6px;
      font: 500 0.82rem/1.2 var(--font-sans); cursor: pointer; text-decoration: none; white-space: nowrap; flex-shrink: 0;
      transition: background 150ms ease, border-color 150ms ease, color 150ms ease;
    }
    .btn:hover:not(:disabled) { border-color: var(--border-strong); background: var(--bg-subtle); }
    .btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); font-weight: 600; }
    .btn-primary:hover:not(:disabled) { background: var(--accent-hover); border-color: var(--accent-hover); }
    .btn-status { font-size: 0.76rem; padding: 0.25rem 0.62rem; min-height: 1.9rem; }
    .btn-status.is-done { background: var(--done-soft); border-color: var(--done-border); color: var(--done); font-weight: 600; }
    .btn-status.is-review { background: var(--review-soft); border-color: var(--review-border); color: var(--review); font-weight: 600; }

    .shell { max-width: 1360px; margin: 0 auto; padding: clamp(1rem, 2.5vw, 1.65rem) clamp(0.75rem, 2.5vw, 1.5rem) 3rem; }
    .intro-bar {
      display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between;
      gap: 1rem; padding-bottom: 1rem; border-bottom: 1px solid var(--border-hairline);
    }
    .page-title { margin: 0; font-family: var(--font-display); font-size: clamp(1.35rem, 2.8vw, 2rem); font-weight: 600; letter-spacing: -0.02em; line-height: 1.15; }
    .page-subtitle { margin: 0.35rem 0 0; max-width: 68ch; color: var(--text-secondary); font-size: 0.9rem; }
    .toolbar-actions { display: flex; flex-wrap: wrap; gap: 0.45rem; }
    .stats-strip {
      display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.75rem;
      margin-top: 1rem; padding: 0.85rem 1rem; background: var(--bg-surface);
      border: 1px solid var(--border-hairline); border-radius: var(--radius);
    }
    .stat-cell { display: flex; flex-direction: column; gap: 0.1rem; }
    .stat-num { font-family: var(--font-mono); font-size: 1.15rem; font-weight: 500; font-variant-numeric: tabular-nums; line-height: 1.1; }
    .stat-num.is-done { color: var(--done); }
    .stat-num.is-review { color: var(--review); }
    .stat-label { font-size: 0.74rem; color: var(--text-muted); }

    .mode-tabs { display: inline-flex; flex-wrap: wrap; gap: 0.25rem; margin-top: 1rem; padding: 0.25rem; background: var(--bg-subtle); border-radius: var(--radius); }
    .mode-tab {
      appearance: none; border: 0; background: transparent;
      color: var(--text-secondary); padding: 0.45rem 0.85rem; border-radius: 6px;
      font: 500 0.83rem/1.2 var(--font-sans); cursor: pointer; font-variant-numeric: tabular-nums; white-space: nowrap;
    }
    .mode-tab.is-active { background: var(--bg-surface); color: var(--text-primary); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,0.06); }

    .filter-bar {
      display: grid; grid-template-columns: minmax(0, 1.8fr) repeat(4, minmax(0, 1fr)) auto;
      gap: 0.55rem; margin-top: 0.85rem; padding: 0.75rem;
      background: var(--bg-surface); border: 1px solid var(--border-hairline); border-radius: var(--radius);
    }
    .filter-bar input, .filter-bar select, .text-input {
      width: 100%; min-width: 0; min-height: 2.25rem; padding: 0.42rem 0.65rem;
      background: var(--bg-canvas); color: var(--text-primary);
      border: 1px solid var(--border-hairline); border-radius: 6px;
      font: 400 0.84rem/1.3 var(--font-sans);
    }
    .results-meta { margin: 0.8rem 0 0.55rem; font-size: 0.8rem; color: var(--text-muted); font-variant-numeric: tabular-nums; display: flex; align-items: center; gap: 0.5rem; }
    .content-area { display: flex; flex-direction: column; gap: 0.65rem; min-width: 0; }
    .card {
      background: var(--bg-surface); border: 1px solid var(--border-hairline);
      border-radius: var(--radius); padding: clamp(0.85rem, 1.8vw, 1.1rem);
      display: flex; flex-direction: column; gap: 0.55rem; min-width: 0;
    }
    .card.is-done { border-color: var(--done-border); }
    .card.is-review { border-color: var(--review-border); }
    .card-top { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 0.65rem; }
    .card-main { min-width: 0; flex: 1 1 18rem; }
    .card-meta { font-size: 0.76rem; color: var(--text-muted); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    .card-title { margin: 0.2rem 0 0; font-size: 0.96rem; font-weight: 600; line-height: 1.42; overflow-wrap: anywhere; }
    .card-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; }
    .origin-note { margin: 0.2rem 0 0; font-size: 0.74rem; color: var(--review); }
    .sublist { margin: 0.2rem 0 0; padding: 0; list-style: none; border-top: 1px solid var(--border-hairline); }
    .sublist-item {
      display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between;
      gap: 0.5rem 0.75rem; padding: 0.6rem 0; border-bottom: 1px solid var(--border-hairline); font-size: 0.85rem;
    }
    .sublist-item:last-child { border-bottom: 0; padding-bottom: 0; }
    .sublist-text { min-width: 0; flex: 1 1 16rem; overflow-wrap: anywhere; }
    .sublist-meta { font-family: var(--font-mono); font-size: 0.74rem; color: var(--text-muted); font-variant-numeric: tabular-nums; }
    details.expander > summary { cursor: pointer; color: var(--accent); font-size: 0.82rem; font-weight: 500; padding: 0.15rem 0; }

    /* Loading Panel */
    .loader-panel {
      padding: 1.5rem; background: var(--bg-surface);
      border: 1px solid var(--border-hairline); border-radius: var(--radius);
      display: flex; flex-direction: column; gap: 1rem;
    }
    .loader-head { display: flex; align-items: center; gap: 0.75rem; }
    .spinner {
      width: 20px; height: 20px; border-radius: 50%; flex-shrink: 0;
      border: 2.5px solid var(--border-hairline); border-top-color: var(--accent);
      animation: bp-spin 0.8s linear infinite;
    }
    @keyframes bp-spin { to { transform: rotate(360deg); } }
    .loader-title { font-weight: 600; font-size: 0.95rem; margin: 0; }
    .loader-sub { font-size: 0.8rem; color: var(--text-muted); margin: 0.1rem 0 0; font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
    .progress-track { width: 100%; height: 8px; background: var(--bg-subtle); border-radius: 999px; overflow: hidden; }
    .progress-fill { height: 100%; background: var(--accent); transition: width 180ms ease; border-radius: 999px; }
    .progress-fill.is-indeterminate { width: 35%; animation: bp-slide 1.2s ease-in-out infinite; }
    @keyframes bp-slide { 0% { transform: translateX(-100%); } 100% { transform: translateX(300%); } }
    .file-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
    .file-table th, .file-table td { text-align: left; padding: 0.5rem 0.6rem; border-bottom: 1px solid var(--border-hairline); }
    .file-table th { color: var(--text-muted); font-weight: 500; font-size: 0.76rem; }
    .file-table tr:last-child td { border-bottom: 0; }
    .mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }

    .state-box {
      padding: 2rem 1rem; text-align: center; color: var(--text-secondary);
      background: var(--bg-surface); border: 1px dashed var(--border-strong); border-radius: var(--radius); font-size: 0.9rem;
    }
    .btn-row { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.65rem; justify-content: center; }
    .pagination-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.65rem; margin-top: 1.25rem; }
    .pagination-bar[hidden], .modal-backdrop[hidden], .toast[hidden], [hidden] { display: none !important; }
    .page-info { font-family: var(--font-mono); font-size: 0.82rem; color: var(--text-secondary); font-variant-numeric: tabular-nums; }

    /* Modal */
    .modal-backdrop {
      position: fixed; inset: 0; z-index: 80; background: rgba(14, 17, 22, 0.62);
      display: flex; align-items: center; justify-content: center; padding: clamp(0.4rem, 1.8vw, 1.25rem);
    }
    .modal-card {
      width: 100%; max-height: 94dvh; display: flex; flex-direction: column;
      background: var(--bg-surface); border: 1px solid var(--border-strong);
      border-radius: 10px; box-shadow: var(--shadow-pop); overflow: hidden;
    }
    .modal-wide { max-width: 1180px; height: 92dvh; }
    .modal-narrow { max-width: 560px; overflow-y: auto; }
    .modal-header {
      display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between;
      gap: 0.65rem; padding: 0.8rem 1rem; border-bottom: 1px solid var(--border-hairline);
    }
    .modal-title-wrap { min-width: 0; flex: 1 1 14rem; }
    .modal-title { margin: 0; font-size: 0.98rem; font-weight: 600; overflow-wrap: anywhere; }
    .modal-subtitle { margin: 0.15rem 0 0; font-size: 0.78rem; color: var(--text-muted); overflow-wrap: anywhere; }
    .modal-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
    .pdf-toolbar {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem;
      padding: 0.45rem 1rem; background: var(--bg-subtle); border-bottom: 1px solid var(--border-hairline);
      font-size: 0.8rem;
    }
    .pdf-toolbar-group { display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap; }
    .page-input {
      width: 3.6rem; min-height: 1.9rem; padding: 0.2rem 0.4rem; text-align: center;
      background: var(--bg-surface); color: var(--text-primary); border: 1px solid var(--border-hairline);
      border-radius: 5px; font-family: var(--font-mono); font-size: 0.8rem; font-variant-numeric: tabular-nums;
    }
    .preview-body { position: relative; flex: 1; min-height: 280px; background: var(--bg-canvas); overflow: auto; display: flex; flex-direction: column; }
    .preview-body iframe { width: 100%; height: 100%; border: 0; flex: 1; }
    .pdf-canvas-wrap { display: flex; justify-content: center; padding: 1rem; flex: 1; overflow: auto; }
    .pdf-canvas-wrap canvas { max-width: 100%; height: auto; box-shadow: 0 4px 18px rgba(0,0,0,0.16); background: #fff; }
    .pdf-loading {
      position: absolute; inset: 0; background: var(--bg-canvas); z-index: 5;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.85rem; padding: 1.5rem;
    }
    .pdf-loading-inner { width: min(380px, 100%); display: flex; flex-direction: column; gap: 0.5rem; text-align: center; }
    .preview-fallback {
      height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center;
      gap: 0.85rem; padding: 2rem 1.5rem; text-align: center; color: var(--text-secondary);
    }
    .page-banner {
      padding: 0.45rem 1rem; background: var(--review-soft); color: var(--review);
      border-bottom: 1px solid var(--review-border); font-size: 0.78rem;
    }
    .sync-body { padding: 1rem; display: flex; flex-direction: column; gap: 0.85rem; }
    .group-heading { margin: 0; font-size: 0.9rem; font-weight: 600; }
    .group-copy { margin: 0.25rem 0 0.5rem; font-size: 0.8rem; color: var(--text-secondary); }
    .field-label { display: block; font-size: 0.78rem; font-weight: 500; color: var(--text-secondary); margin: 0.45rem 0 0.2rem; }
    .divider { border: 0; border-top: 1px solid var(--border-hairline); margin: 0.2rem 0; }
    .sync-feedback { margin: 0; font-size: 0.8rem; color: var(--accent); min-height: 1.1rem; }
    .toast {
      position: fixed; bottom: 1rem; left: 50%; transform: translateX(-50%); z-index: 120;
      background: var(--text-primary); color: var(--bg-surface);
      padding: 0.55rem 1rem; border-radius: 6px; font-size: 0.82rem; box-shadow: var(--shadow-pop);
    }
    .site-footer { border-top: 1px solid var(--border-hairline); background: var(--bg-surface); padding: 1.15rem clamp(0.75rem, 2.5vw, 1.5rem); font-size: 0.78rem; color: var(--text-muted); }
    .footer-inner { max-width: 1360px; margin: 0 auto; display: flex; flex-direction: column; gap: 0.25rem; }
    .footer-inner p { margin: 0; }

    @media (max-width: 1080px) {
      .primary-nav { display: none; }
      .mobile-nav { display: flex; }
      .filter-bar { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .filter-search { grid-column: 1 / -1; }
      .stats-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (max-width: 640px) {
      .filter-bar { grid-template-columns: minmax(0, 1fr); }
      .stats-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .modal-wide { height: 95dvh; }
    }
  </style>
</head>
<body>
  <header class="site-header">
    <div class="header-inner">
      <a class="brand-name" href="./index.html">CivilsAtlas</a>
      <nav class="primary-nav" aria-label="Archive pages">
        <a class="nav-link is-active" href="./toppers.html">Toppers</a>
        <a class="nav-link" href="./gs.html">GS Bank</a>
        <a class="nav-link" href="./essay.html">Essay</a>
        <a class="nav-link" href="./optionals.html">Optionals</a>
        <a class="nav-link" href="./sociology.html">Sociology</a>
        <a class="nav-link" href="./prelims/index.html">Prelims PYQ</a>
      </nav>
      <div class="header-actions">
        <button type="button" class="btn" id="btn-open-sync">Save &amp; Sync</button>
      </div>
    </div>
    <nav class="mobile-nav" aria-label="Archive pages">
      <a class="nav-link is-active" href="./toppers.html">Toppers</a>
      <a class="nav-link" href="./gs.html">GS Bank</a>
      <a class="nav-link" href="./essay.html">Essay</a>
      <a class="nav-link" href="./optionals.html">Optionals</a>
      <a class="nav-link" href="./sociology.html">Sociology</a>
      <a class="nav-link" href="./prelims/index.html">Prelims PYQ</a>
    </nav>
  </header>

  <main class="shell">
    <section class="intro-bar">
      <div>
        <h1 class="page-title">Topper Answer Copies &amp; Questions</h1>
        <p class="page-subtitle">Compare multiple toppers on the same prompt, search all extracted questions across GS I–IV &amp; Essay, filter by official syllabus topics, and open the exact answer page inside each PDF.</p>
      </div>
      <div class="toolbar-actions">
        <button type="button" class="btn" id="btn-theme">Dark Mode</button>
        <button type="button" class="btn" id="btn-reload-cache" title="Clear browser cache and re-download datasets">Refresh Data</button>
      </div>
    </section>

    <div class="stats-strip" aria-label="Archive counts">
      <div class="stat-cell"><span class="stat-num" id="stat-qs">—</span><span class="stat-label">Questions</span></div>
      <div class="stat-cell"><span class="stat-num" id="stat-toppers">—</span><span class="stat-label">Toppers</span></div>
      <div class="stat-cell"><span class="stat-num" id="stat-copies">—</span><span class="stat-label">Booklets</span></div>
      <div class="stat-cell"><span class="stat-num is-done" id="stat-done">0</span><span class="stat-label">Completed</span></div>
      <div class="stat-cell"><span class="stat-num is-review" id="stat-review">0</span><span class="stat-label">For Review</span></div>
    </div>

    <div class="mode-tabs" role="tablist" aria-label="Browse mode">
      <button type="button" class="mode-tab is-active" data-mode="compare" role="tab" aria-selected="true">Compare by Question</button>
      <button type="button" class="mode-tab" data-mode="allq" role="tab" aria-selected="false">All Extracted Questions</button>
      <button type="button" class="mode-tab" data-mode="topper" role="tab" aria-selected="false">Browse by Topper</button>
    </div>

    <section class="filter-bar" aria-label="Search and filter topper archive">
      <div class="filter-search">
        <label class="sr-only" for="filter-q">Search</label>
        <input id="filter-q" type="search" placeholder="Search question text, topic, topper name, AIR, or institute…">
      </div>
      <div>
        <label class="sr-only" for="filter-paper">Paper</label>
        <select id="filter-paper">
          <option value="">All Papers</option>
          <option value="GS1">GS1</option>
          <option value="GS2">GS2</option>
          <option value="GS3">GS3</option>
          <option value="GS4">GS4</option>
          <option value="Essay">Essay</option>
        </select>
      </div>
      <div>
        <label class="sr-only" for="filter-topic">Syllabus topic</label>
        <select id="filter-topic"><option value="">All Syllabus Topics</option></select>
      </div>
      <div>
        <label class="sr-only" for="filter-extra">Year / Min Toppers</label>
        <select id="filter-extra"></select>
      </div>
      <div>
        <label class="sr-only" for="filter-status">Status</label>
        <select id="filter-status">
          <option value="">All Statuses</option>
          <option value="done">Completed</option>
          <option value="review">For Review</option>
          <option value="pending">Not Started</option>
        </select>
      </div>
      <button type="button" class="btn" id="btn-reset">Reset</button>
    </section>

    <div class="results-meta" id="results-meta" aria-live="polite">Initializing archive…</div>
    <section id="content-area" class="content-area"></section>
    <div class="pagination-bar" id="pagination-bar" hidden></div>
  </main>

  <footer class="site-footer">
    <div class="footer-inner">
      <p>CivilsAtlas Toppers Archive — parallel loading with live progress and exact-page PDF.js viewing where publisher CORS allows.</p>
      <p>Legacy cdn.visionias.in S3 links return HTTP 403 AccessDenied from the origin server; those entries include an archive search fallback.</p>
    </div>
  </footer>

  <!-- Exact-Page PDF Preview Modal -->
  <div class="modal-backdrop" id="preview-modal" hidden role="dialog" aria-modal="true" aria-labelledby="preview-title">
    <div class="modal-card modal-wide">
      <div class="modal-header">
        <div class="modal-title-wrap">
          <h2 class="modal-title" id="preview-title">PDF Preview</h2>
          <p class="modal-subtitle" id="preview-subtitle"></p>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-status" id="preview-done">Mark Done</button>
          <button type="button" class="btn btn-status" id="preview-review">For Review</button>
          <a class="btn btn-primary" id="preview-ext" href="#" target="_blank" rel="noopener noreferrer">Open Tab</a>
          <button type="button" class="btn" id="preview-close" aria-label="Close preview">Close</button>
        </div>
      </div>
      <div class="page-banner" id="preview-banner" hidden></div>
      <div class="pdf-toolbar" id="pdf-toolbar" hidden>
        <div class="pdf-toolbar-group">
          <button type="button" class="btn" id="pdf-prev">Prev</button>
          <span class="mono">Page</span>
          <input type="number" class="page-input" id="pdf-page-input" min="1" value="1" aria-label="Page number">
          <span class="mono" id="pdf-page-total">of —</span>
          <button type="button" class="btn" id="pdf-next">Next</button>
        </div>
        <div class="pdf-toolbar-group">
          <button type="button" class="btn" id="pdf-zoom-out">−</button>
          <span class="mono" id="pdf-zoom-label">125%</span>
          <button type="button" class="btn" id="pdf-zoom-in">+</button>
          <button type="button" class="btn" id="pdf-switch-native">Browser Frame</button>
        </div>
      </div>
      <div class="preview-body">
        <div class="pdf-loading" id="pdf-loading" hidden>
          <div class="spinner" aria-hidden="true"></div>
          <div class="pdf-loading-inner">
            <div id="pdf-loading-msg" class="loader-title">Opening PDF…</div>
            <div class="progress-track"><div class="progress-fill is-indeterminate" id="pdf-loading-bar"></div></div>
            <div id="pdf-loading-sub" class="loader-sub">Connecting to document host…</div>
          </div>
        </div>
        <div class="pdf-canvas-wrap" id="pdf-canvas-wrap" hidden>
          <canvas id="pdf-canvas"></canvas>
        </div>
        <iframe id="preview-iframe" title="Document preview" hidden sandbox="allow-scripts allow-same-origin allow-popups allow-forms"></iframe>
        <div id="preview-fallback" class="preview-fallback" hidden>
          <p id="preview-fallback-msg" style="max-width:58ch;margin:0;"></p>
          <div class="btn-row">
            <a class="btn btn-primary" id="preview-fallback-open" href="#" target="_blank" rel="noopener noreferrer">Open Original Page</a>
            <a class="btn" id="preview-fallback-gdocs" href="#" target="_blank" rel="noopener noreferrer">Open in Docs Viewer</a>
            <a class="btn" id="preview-fallback-search" href="#" target="_blank" rel="noopener noreferrer">Find Archived Copy</a>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Save & Sync Modal -->
  <div class="modal-backdrop" id="sync-modal" hidden role="dialog" aria-modal="true" aria-labelledby="sync-title">
    <div class="modal-card modal-narrow">
      <div class="modal-header">
        <div class="modal-title-wrap">
          <h2 class="modal-title" id="sync-title">Progress Save &amp; Sync</h2>
          <p class="modal-subtitle">Progress saves automatically in this browser. Export JSON or connect your deployed Google Apps Script Web App URL.</p>
        </div>
        <button type="button" class="btn" id="sync-close">Close</button>
      </div>
      <div class="sync-body">
        <div>
          <h3 class="group-heading">JSON Backup</h3>
          <p class="group-copy">Export or import saved progress keys (upsc-toppers-progress, upsc-progress, pre-*, soc-*).</p>
          <div class="btn-row" style="justify-content:flex-start;">
            <button type="button" class="btn" id="btn-export">Export JSON</button>
            <label class="btn">Import JSON<input type="file" id="input-import" accept="application/json,.json" hidden></label>
          </div>
        </div>
        <hr class="divider">
        <div>
          <h3 class="group-heading">Google Apps Script URL</h3>
          <label class="field-label" for="sync-url">Web App URL (/exec)</label>
          <input class="text-input" id="sync-url" type="url" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off">
          <label class="field-label" for="sync-token">Optional Sync Token</label>
          <input class="text-input" id="sync-token" type="password" placeholder="Leave blank if none" autocomplete="off">
          <div class="btn-row" style="justify-content:flex-start;">
            <button type="button" class="btn btn-primary" id="btn-push">Connect &amp; Push</button>
            <button type="button" class="btn" id="btn-pull">Pull from Sheet</button>
            <button type="button" class="btn" id="btn-disconnect">Disconnect</button>
          </div>
        </div>
        <p class="sync-feedback" id="sync-feedback" aria-live="polite"></p>
      </div>
    </div>
  </div>

  <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>

  <script>
  (() => {
    'use strict';
    const TOPPERS_KEY = 'upsc-toppers-progress';
    const GS_KEY = 'upsc-progress';
    const THEME_KEY = 'mainsprep-theme';
    const SYNC_URL_KEY = 'bp-open-sync-url';
    const SYNC_TOKEN_KEY = 'bp-open-sync-token';
    const DATA_CACHE_NAME = 'bharatprep-open-data-v2';
    const PAGE_SIZE = 40;
    const PDFJS_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.min.mjs';
    const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs';

    const state = {
      mode: 'compare',
      q: '', paper: '', topicId: '', extra: '', status: '', page: 1,
      copies: null, questions: null, syllabus: null,
      toppersList: [], urlMeta: new Map(), groups: [], allRows: [], syllabusNodes: [],
      progress: readJson(TOPPERS_KEY, {}),
      preview: { key: '', title: '', subtitle: '', url: '', directUrl: '', page: 1, pdfDoc: null, numPages: 0, scale: 1.25, renderTask: null, usingPdfJs: false },
    };

    const dom = {
      statQs: document.getElementById('stat-qs'),
      statToppers: document.getElementById('stat-toppers'),
      statCopies: document.getElementById('stat-copies'),
      statDone: document.getElementById('stat-done'),
      statReview: document.getElementById('stat-review'),
      filterQ: document.getElementById('filter-q'),
      filterPaper: document.getElementById('filter-paper'),
      filterTopic: document.getElementById('filter-topic'),
      filterExtra: document.getElementById('filter-extra'),
      filterStatus: document.getElementById('filter-status'),
      resultsMeta: document.getElementById('results-meta'),
      area: document.getElementById('content-area'),
      pagBar: document.getElementById('pagination-bar'),
      previewModal: document.getElementById('preview-modal'),
      previewTitle: document.getElementById('preview-title'),
      previewSubtitle: document.getElementById('preview-subtitle'),
      previewBanner: document.getElementById('preview-banner'),
      previewDone: document.getElementById('preview-done'),
      previewReview: document.getElementById('preview-review'),
      previewExt: document.getElementById('preview-ext'),
      pdfToolbar: document.getElementById('pdf-toolbar'),
      pdfPrev: document.getElementById('pdf-prev'),
      pdfNext: document.getElementById('pdf-next'),
      pdfPageInput: document.getElementById('pdf-page-input'),
      pdfPageTotal: document.getElementById('pdf-page-total'),
      pdfZoomOut: document.getElementById('pdf-zoom-out'),
      pdfZoomIn: document.getElementById('pdf-zoom-in'),
      pdfZoomLabel: document.getElementById('pdf-zoom-label'),
      pdfSwitchNative: document.getElementById('pdf-switch-native'),
      pdfLoading: document.getElementById('pdf-loading'),
      pdfLoadingMsg: document.getElementById('pdf-loading-msg'),
      pdfLoadingBar: document.getElementById('pdf-loading-bar'),
      pdfLoadingSub: document.getElementById('pdf-loading-sub'),
      pdfCanvasWrap: document.getElementById('pdf-canvas-wrap'),
      pdfCanvas: document.getElementById('pdf-canvas'),
      previewIframe: document.getElementById('preview-iframe'),
      previewFallback: document.getElementById('preview-fallback'),
      previewFallbackMsg: document.getElementById('preview-fallback-msg'),
      previewFallbackOpen: document.getElementById('preview-fallback-open'),
      previewFallbackGdocs: document.getElementById('preview-fallback-gdocs'),
      previewFallbackSearch: document.getElementById('preview-fallback-search'),
      syncModal: document.getElementById('sync-modal'),
      syncUrl: document.getElementById('sync-url'),
      syncToken: document.getElementById('sync-token'),
      syncFeedback: document.getElementById('sync-feedback'),
      btnTheme: document.getElementById('btn-theme'),
      toast: document.getElementById('toast'),
    };

    function el(tag, attrs, children) {
      const node = document.createElement(tag);
      if (attrs) {
        for (const [k, v] of Object.entries(attrs)) {
          if (v === undefined || v === null || v === false) continue;
          if (k === 'class') node.className = v;
          else if (k === 'text') node.textContent = String(v);
          else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
          else if (v === true) node.setAttribute(k, '');
          else node.setAttribute(k, String(v));
        }
      }
      if (children !== undefined && children !== null) {
        for (const c of (Array.isArray(children) ? children : [children])) {
          if (c === null || c === undefined || c === false) continue;
          node.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
        }
      }
      return node;
    }
    function readJson(k, fb) { try { const r = localStorage.getItem(k); const p = r ? JSON.parse(r) : fb; return p && typeof p === 'object' ? p : fb; } catch { return fb; } }
    function writeJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { showToast('Browser storage full.'); } }
    function today() { return new Date().toISOString().slice(0, 10); }
    function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
    function fmtMb(bytes) { return (bytes / 1048576).toFixed(1) + ' MB'; }
    function safeUrl(raw) { try { const u = new URL(String(raw || '').trim()); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''; } catch { return ''; } }
    function withPage(raw, p) { const s = safeUrl(raw); return s ? (p > 0 ? s.split('#')[0] + '#page=' + p : s) : ''; }
    function isDriveUrl(raw) { return /drive\\.google\\.com\\/(file\\/d\\/|open\\?id=)/i.test(String(raw || '')); }
    function drivePreview(raw, p) {
      const s = safeUrl(raw);
      const m = s.match(/drive\\.google\\.com\\/file\\/d\\/([^/?#]+)/i) || s.match(/drive\\.google\\.com\\/open\\?id=([^&#]+)/i);
      return m ? 'https://drive.google.com/file/d/' + encodeURIComponent(m[1]) + '/preview' + (p > 0 ? '#page=' + p : '') : '';
    }
    function isLegacyVision(url) { return /^https?:\\/\\/cdn\\.visionias\\.in\\/toppersanswerbooklet\\//i.test(String(url || '')); }
    function searchUrl(q) { return 'https://www.google.com/search?q=' + encodeURIComponent(String(q || '').trim() + ' UPSC topper copy pdf'); }
    function gdocsUrl(url) { return 'https://docs.google.com/gview?embedded=true&url=' + encodeURIComponent(url); }

    let toastTimer = null;
    function showToast(msg) { dom.toast.textContent = msg; dom.toast.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { dom.toast.hidden = true; }, 2800); }

    function getStatus(key) { const v = state.progress[key]; return v && (v.s === 'done' || v.s === 'review') ? v.s : ''; }
    function setStatus(key, next) {
      if (getStatus(key) === next || !next) delete state.progress[key];
      else state.progress[key] = { s: next, d: today() };
      writeJson(TOPPERS_KEY, state.progress);
      updateCounts();
      if (!dom.previewModal.hidden && state.preview.key === key) syncPreviewButtons();
    }
    function updateCounts() {
      let d = 0, r = 0;
      for (const v of Object.values(state.progress)) { if (v && v.s === 'done') d++; else if (v && v.s === 'review') r++; }
      dom.statDone.textContent = d.toLocaleString();
      dom.statReview.textContent = r.toLocaleString();
    }
    function statusBtns(key) {
      const st = getStatus(key);
      return [
        el('button', { type: 'button', class: 'btn btn-status' + (st === 'done' ? ' is-done' : ''), text: st === 'done' ? 'Done' : 'Mark Done', onClick: () => { setStatus(key, 'done'); render(); } }),
        el('button', { type: 'button', class: 'btn btn-status' + (st === 'review' ? ' is-review' : ''), text: st === 'review' ? 'In Review' : 'Review', onClick: () => { setStatus(key, 'review'); render(); } }),
      ];
    }
    function syncPreviewButtons() {
      const st = state.preview.key ? getStatus(state.preview.key) : '';
      dom.previewDone.className = 'btn btn-status' + (st === 'done' ? ' is-done' : '');
      dom.previewDone.textContent = st === 'done' ? 'Done' : 'Mark Done';
      dom.previewReview.className = 'btn btn-status' + (st === 'review' ? ' is-review' : '');
      dom.previewReview.textContent = st === 'review' ? 'In Review' : 'For Review';
    }

    // ---- PDF.js Loader & Exact-Page Renderer ----
    let pdfjsPromise = null;
    async function loadPdfJs() {
      if (!pdfjsPromise) {
        pdfjsPromise = import(PDFJS_CDN).then((mod) => {
          mod.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
          return mod;
        });
      }
      return pdfjsPromise;
    }

    function setPdfLoading(show, msg, sub, pct) {
      dom.pdfLoading.hidden = !show;
      if (!show) return;
      dom.pdfLoadingMsg.textContent = msg || 'Loading PDF…';
      dom.pdfLoadingSub.textContent = sub || '';
      if (pct !== null && pct !== undefined) {
        dom.pdfLoadingBar.classList.remove('is-indeterminate');
        dom.pdfLoadingBar.style.width = Math.max(4, Math.min(100, pct)) + '%';
      } else {
        dom.pdfLoadingBar.classList.add('is-indeterminate');
        dom.pdfLoadingBar.style.width = '';
      }
    }

    async function renderPdfPage(num) {
      const pv = state.preview;
      if (!pv.pdfDoc) return;
      const target = Math.max(1, Math.min(pv.numPages, Number(num) || 1));
      pv.page = target;
      dom.pdfPageInput.value = String(target);
      dom.pdfPrev.disabled = target <= 1;
      dom.pdfNext.disabled = target >= pv.numPages;
      dom.pdfZoomLabel.textContent = Math.round(pv.scale * 100) + '%';
      if (pv.renderTask) { try { pv.renderTask.cancel(); } catch {} }
      const page = await pv.pdfDoc.getPage(target);
      const viewport = page.getViewport({ scale: pv.scale });
      const canvas = dom.pdfCanvas;
      const ctx = canvas.getContext('2d');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const task = page.render({ canvasContext: ctx, viewport });
      pv.renderTask = task;
      await task.promise;
    }

    function showFallbackView(opts, msg, showIframeUrl) {
      setPdfLoading(false);
      dom.pdfToolbar.hidden = true;
      dom.pdfCanvasWrap.hidden = true;
      const direct = withPage(opts.url, opts.page || 0);
      if (showIframeUrl) {
        dom.previewIframe.src = showIframeUrl;
        dom.previewIframe.hidden = false;
        dom.previewFallback.hidden = true;
      } else {
        dom.previewIframe.src = 'about:blank';
        dom.previewIframe.hidden = true;
        dom.previewFallback.hidden = false;
        dom.previewFallbackMsg.textContent = msg;
        dom.previewFallbackOpen.href = direct || '#';
        dom.previewFallbackOpen.textContent = opts.page > 0 ? 'Open Original p.' + opts.page : 'Open Original PDF';
        dom.previewFallbackOpen.hidden = !direct;
        dom.previewFallbackGdocs.href = gdocsUrl(safeUrl(opts.url));
        dom.previewFallbackGdocs.hidden = !direct || isLegacyVision(opts.url) || isDriveUrl(opts.url);
        dom.previewFallbackSearch.href = searchUrl(opts.title || opts.subtitle);
      }
    }

    async function openPreview(opts) {
      const targetPage = Math.max(1, Number(opts.page) || 1);
      const direct = withPage(opts.url, opts.page || 0);
      const embed = drivePreview(opts.url, opts.page || 0);
      if (state.preview.pdfDoc) { try { state.preview.pdfDoc.destroy(); } catch {} }
      state.preview = { key: opts.key, title: opts.title, subtitle: opts.subtitle, url: opts.url, directUrl: direct, page: targetPage, pdfDoc: null, numPages: 0, scale: 1.25, renderTask: null, usingPdfJs: false };

      dom.previewTitle.textContent = opts.title || 'PDF Preview';
      dom.previewSubtitle.textContent = opts.subtitle || '';
      dom.previewExt.href = direct || '#';
      dom.previewExt.textContent = opts.page > 0 ? 'Open Tab p.' + opts.page : 'Open Tab';
      dom.previewExt.hidden = !direct;
      dom.previewBanner.hidden = true;
      dom.previewFallback.hidden = true;
      dom.previewIframe.hidden = true;
      dom.pdfCanvasWrap.hidden = true;
      dom.pdfToolbar.hidden = true;
      syncPreviewButtons();
      dom.previewModal.hidden = false;

      if (isLegacyVision(opts.url)) {
        showFallbackView(opts, 'This legacy cdn.visionias.in booklet returns HTTP 403 AccessDenied from the origin server. Use "Find Archived Copy" to locate a mirror.', '');
        return;
      }

      if (embed) {
        dom.previewBanner.textContent = 'Target answer is on Page ' + targetPage + '. Google Drive preview ignores #page=' + targetPage + ' links — scroll to page ' + targetPage + ' or open the file in a new tab.';
        dom.previewBanner.hidden = false;
        showFallbackView(opts, '', embed);
        return;
      }

      // Attempt exact-page rendering via PDF.js (works on CORS-enabled hosts like NextIAS S3, Vajiram, VisionIAS _public/assets)
      setPdfLoading(true, 'Opening exact answer page ' + targetPage + '…', 'Loading PDF engine & fetching document…', null);
      try {
        const pdfjs = await loadPdfJs();
        const loadingTask = pdfjs.getDocument({ url: safeUrl(opts.url), withCredentials: false });
        loadingTask.onProgress = (p) => {
          if (p.total > 0) {
            const pct = Math.min(100, Math.round((p.loaded / p.total) * 100));
            setPdfLoading(true, 'Downloading PDF (' + pct + '%)…', fmtMb(p.loaded) + ' / ' + fmtMb(p.total) + ' — jumping to page ' + targetPage, pct);
          } else {
            setPdfLoading(true, 'Downloading PDF…', fmtMb(p.loaded) + ' downloaded — jumping to page ' + targetPage, null);
          }
        };
        const pdfDoc = await loadingTask.promise;
        if (state.preview.url !== opts.url || dom.previewModal.hidden) { try { pdfDoc.destroy(); } catch {} return; }
        state.preview.pdfDoc = pdfDoc;
        state.preview.numPages = pdfDoc.numPages;
        state.preview.usingPdfJs = true;
        dom.pdfPageTotal.textContent = 'of ' + pdfDoc.numPages;
        dom.pdfPageInput.max = String(pdfDoc.numPages);
        dom.pdfToolbar.hidden = false;
        dom.pdfCanvasWrap.hidden = false;
        setPdfLoading(true, 'Rendering page ' + targetPage + ' of ' + pdfDoc.numPages + '…', 'Preparing canvas…', 100);
        await renderPdfPage(targetPage);
        setPdfLoading(false);
      } catch (err) {
        if (state.preview.url !== opts.url || dom.previewModal.hidden) return;
        dom.previewBanner.textContent = 'Publisher blocked direct CORS access for page-level rendering. Showing browser frame targeting page ' + targetPage + ' — if blank, click "Open Tab p.' + targetPage + '".';
        dom.previewBanner.hidden = false;
        showFallbackView(opts, 'This host blocked inline preview (CORS or X-Frame-Options). Click "Open Original p.' + targetPage + '" to jump straight to the answer in a new tab.', direct);
      }
    }

    function closePreview() {
      dom.previewModal.hidden = true;
      dom.previewIframe.src = 'about:blank';
      if (state.preview.pdfDoc) { try { state.preview.pdfDoc.destroy(); } catch {} state.preview.pdfDoc = null; }
      render();
    }

    // ---- Parallel Live-Progress Data Loader ----
    const FILE_SPECS = [
      { key: 'copies', name: 'topperscopy-copies.json', label: 'Toppers & Booklets (~1.6 MB)', approxBytes: 1673752 },
      { key: 'syllabus', name: 'topperscopy-syllabus.json', label: 'Official Syllabus (34 KB)', approxBytes: 34097 },
      { key: 'questions', name: 'topperscopy-questions.json', label: 'Extracted Questions (~12.9 MB)', approxBytes: 12948934 },
    ];
    const loaderState = FILE_SPECS.map((s) => ({ ...s, status: 'pending', received: 0, total: s.approxBytes, note: 'Waiting…' }));

    function renderLoaderPanel(stageMsg, overallPct, isIndeterminate) {
      dom.resultsMeta.textContent = stageMsg;
      const rows = loaderState.map((f) => {
        const pct = f.status === 'ready' ? 100 : (f.total > 0 ? Math.min(99, Math.round((f.received / f.total) * 100)) : 0);
        return el('tr', null, [
          el('td', { text: f.label }),
          el('td', { class: 'mono', text: f.status === 'ready' ? 'Ready' : f.status === 'error' ? 'Failed' : f.status === 'cached' ? 'Cached' : f.status === 'parsing' ? 'Parsing' : f.status === 'downloading' ? 'Downloading' : 'Waiting' }),
          el('td', { class: 'mono', text: f.received > 0 ? fmtMb(f.received) + (f.status === 'downloading' && f.total > f.received ? ' / ~' + fmtMb(f.total) : '') : '—' }),
          el('td', { class: 'mono', text: f.status === 'ready' ? '100%' : (f.received > 0 ? pct + '%' : '—') }),
        ]);
      });
      dom.area.textContent = '';
      dom.area.appendChild(el('div', { class: 'loader-panel' }, [
        el('div', { class: 'loader-head' }, [
          el('div', { class: 'spinner', 'aria-hidden': 'true' }),
          el('div', null, [
            el('p', { class: 'loader-title', text: stageMsg }),
            el('p', { class: 'loader-sub', text: 'Downloading 3 archive files in parallel so the page opens faster.' }),
          ]),
        ]),
        el('div', { class: 'progress-track' }, [
          el('div', { class: 'progress-fill' + (isIndeterminate ? ' is-indeterminate' : ''), style: isIndeterminate ? '' : 'width:' + Math.max(4, Math.min(100, overallPct)) + '%' }),
        ]),
        el('table', { class: 'file-table' }, [
          el('thead', null, el('tr', null, [el('th', { text: 'Dataset' }), el('th', { text: 'State' }), el('th', { text: 'Downloaded' }), el('th', { text: 'Progress' })])),
          el('tbody', null, rows),
        ]),
      ]));
    }

    function updateLoaderUi(msg) {
      const total = loaderState.reduce((a, f) => a + Math.max(f.total, f.received), 0);
      const recv = loaderState.reduce((a, f) => a + (f.status === 'ready' ? Math.max(f.total, f.received) : f.received), 0);
      const pct = total > 0 ? Math.min(99, Math.round((recv / total) * 100)) : 0;
      renderLoaderPanel(msg || ('Downloading archive… ' + pct + '%'), pct, recv === 0);
    }

    function baseDirHref() {
      const href = window.location.href.split('#')[0].split('?')[0];
      return href.endsWith('/') ? href : href.slice(0, href.lastIndexOf('/') + 1);
    }
    function dataCandidates(fileName) {
      const base = baseDirHref();
      return [new URL('data/' + fileName, base).href, new URL(fileName, base).href];
    }

    async function fetchWithProgress(url, entry) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 90000) : null;
      try {
        const res = await fetch(url, { signal: ctrl ? ctrl.signal : undefined, cache: 'default' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const enc = res.headers.get('content-encoding') || '';
        const cl = Number(res.headers.get('content-length')) || 0;
        // Never use compressed content-length as decompressed denominator!
        const denom = !enc && cl > 0 ? cl : entry.approxBytes;
        entry.total = denom;
        if (!res.body || !res.body.getReader) {
          const text = await res.text();
          entry.received = text.length;
          entry.status = 'parsing';
          updateLoaderUi();
          return { data: JSON.parse(text), text };
        }
        const reader = res.body.getReader();
        const chunks = [];
        let received = 0, lastReport = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.byteLength;
          entry.received = received;
          const now = Date.now();
          if (now - lastReport > 120) {
            lastReport = now;
            updateLoaderUi();
          }
        }
        const merged = new Uint8Array(received);
        let offset = 0;
        for (const c of chunks) { merged.set(c, offset); offset += c.byteLength; }
        entry.status = 'parsing';
        updateLoaderUi('Parsing ' + entry.name + '…');
        const text = new TextDecoder('utf-8').decode(merged);
        return { data: JSON.parse(text), text };
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    async function loadFile(entry) {
      const urls = dataCandidates(entry.name);
      const cacheApi = typeof caches !== 'undefined' ? caches : null;
      if (cacheApi) {
        try {
          const cache = await cacheApi.open(DATA_CACHE_NAME);
          for (const u of urls) {
            const hit = await cache.match(u);
            if (hit) {
              entry.status = 'cached';
              updateLoaderUi('Opening cached ' + entry.name + '…');
              const data = await hit.json();
              entry.received = entry.total;
              entry.status = 'ready';
              updateLoaderUi();
              return data;
            }
          }
        } catch {}
      }
      let lastErr = null;
      entry.status = 'downloading';
      updateLoaderUi();
      for (const u of urls) {
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            const { data, text } = await fetchWithProgress(u, entry);
            entry.status = 'ready';
            updateLoaderUi();
            if (cacheApi) {
              try {
                const cache = await cacheApi.open(DATA_CACHE_NAME);
                await cache.put(u, new Response(text, { headers: { 'Content-Type': 'application/json' } }));
              } catch {}
            }
            return data;
          } catch (err) {
            lastErr = err;
            if (err && /HTTP 404/.test(String(err.message))) break;
            if (attempt < 3) await sleep(attempt === 1 ? 600 : 1400);
          }
        }
      }
      entry.status = 'error';
      updateLoaderUi();
      throw new Error('Could not load ' + entry.name + ' (' + (lastErr && lastErr.message || 'network error') + ')');
    }

    function populateSyllabusDropdown() {
      dom.filterTopic.textContent = '';
      dom.filterTopic.appendChild(el('option', { value: '', text: 'All Syllabus Topics' }));
      if (!state.syllabus || !state.syllabus.papers) return;
      const nodes = [];
      for (const [pKey, pObj] of Object.entries(state.syllabus.papers)) {
        if (state.paper && pKey !== state.paper) continue;
        for (const n of (pObj && pObj.nodes) || []) nodes.push({ id: n.id, paper: pKey, label: pKey + ' · ' + n.t, kw: n.kw || [] });
      }
      state.syllabusNodes = nodes;
      for (const n of nodes) dom.filterTopic.appendChild(el('option', { value: n.id, text: n.label.length > 68 ? n.label.slice(0, 65) + '…' : n.label }));
      if (nodes.some((n) => n.id === state.topicId)) dom.filterTopic.value = state.topicId;
      else { state.topicId = ''; dom.filterTopic.value = ''; }
    }

    function populateExtraDropdown() {
      dom.filterExtra.textContent = '';
      if (state.mode === 'compare') {
        dom.filterExtra.appendChild(el('option', { value: '', text: 'Any attempt count' }));
        dom.filterExtra.appendChild(el('option', { value: '2', text: '2+ toppers (Compare)' }));
        dom.filterExtra.appendChild(el('option', { value: '3', text: '3+ toppers' }));
        dom.filterExtra.appendChild(el('option', { value: '5', text: '5+ toppers' }));
        dom.filterExtra.appendChild(el('option', { value: '10', text: '10+ toppers' }));
      } else {
        dom.filterExtra.appendChild(el('option', { value: '', text: 'All Years' }));
        const years = new Set();
        for (const t of state.toppersList) if (t.year) years.add(String(t.year));
        for (const y of [...years].sort((a, b) => Number(b) - Number(a))) dom.filterExtra.appendChild(el('option', { value: y, text: y }));
      }
      dom.filterExtra.value = state.extra;
    }

    async function buildIndexes() {
      const copies = state.copies, qd = state.questions;
      const urlMeta = new Map(), tList = [];
      let totalCopies = 0;
      for (const [name, info] of Object.entries((copies && copies.toppers) || {})) {
        const arr = info.copies || [];
        totalCopies += arr.length;
        tList.push({ name, air: info.air || 0, year: info.year || 0, copies: arr });
        for (const c of arr) if (c && c[2] && !urlMeta.has(c[2])) urlMeta.set(c[2], { topper: name, air: info.air || 0, year: info.year || 0, paper: c[0] || '', source: c[1] || '' });
      }
      tList.sort((a, b) => (b.year - a.year) || ((a.air || 9999) - (b.air || 9999)) || a.name.localeCompare(b.name));
      state.toppersList = tList;
      state.urlMeta = urlMeta;

      const urls = (qd && qd.u) || [], qs = (qd && qd.q) || [], rows = (qd && qd.r) || [];
      const gMap = new Map(), allRows = [];
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const u = urls[row[0]], qt = qs[row[2]];
        if (u && qt) {
          const page = Number(row[1]) || 0;
          const meta = urlMeta.get(u) || { topper: 'Unknown', air: 0, year: 0, paper: '', source: '' };
          const qLower = qt.toLowerCase();
          allRows.push({ u, page, qt, qLower, ...meta });
          const norm = qLower.replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 120);
          if (norm) {
            let g = gMap.get(norm);
            if (!g) { g = { key: norm, text: qt, textLower: qLower, items: [], papers: new Set() }; gMap.set(norm, g); }
            if (meta.paper) g.papers.add(meta.paper);
            g.items.push({ url: u, page, ...meta });
          }
        }
        if (i > 0 && i % 15000 === 0) {
          renderLoaderPanel('Indexing ' + i.toLocaleString() + ' / ' + rows.length.toLocaleString() + ' questions…', 90 + Math.round((i / rows.length) * 10), false);
          await sleep(0);
        }
      }
      const groups = [...gMap.values()].map((g) => ({ key: g.key, text: g.text, textLower: g.textLower, items: g.items, papers: [...g.papers] }));
      groups.sort((a, b) => b.items.length - a.items.length);
      state.groups = groups;
      state.allRows = allRows;
      dom.statQs.textContent = allRows.length.toLocaleString();
      dom.statToppers.textContent = tList.length.toLocaleString();
      dom.statCopies.textContent = totalCopies.toLocaleString();
      const tabs = document.querySelectorAll('.mode-tab');
      tabs[0].textContent = 'Compare by Question (' + groups.length.toLocaleString() + ')';
      tabs[1].textContent = 'All Questions (' + allRows.length.toLocaleString() + ')';
      tabs[2].textContent = 'Browse by Topper (' + tList.length.toLocaleString() + ')';
      populateSyllabusDropdown();
      populateExtraDropdown();
    }

    function getSelectedTopicKeywords() { if (!state.topicId) return null; const n = state.syllabusNodes.find((x) => x.id === state.topicId); return n ? (n.kw || []) : null; }
    function matchesTopicKw(textLower, kws) { if (!kws) return true; for (const kw of kws) if (kw && textLower.includes(kw)) return true; return false; }

    function render() {
      if (!state.copies || !state.questions) return;
      const area = dom.area;
      area.textContent = '';
      const q = state.q.trim().toLowerCase();
      const kws = getSelectedTopicKeywords();
      let total = 0, shown = 0;

      if (state.mode === 'compare') {
        const minCount = Number(state.extra) || 1;
        const hits = [];
        for (const g of state.groups) {
          if (g.items.length < minCount) continue;
          if (state.paper && !g.papers.includes(state.paper)) continue;
          if (kws && !matchesTopicKw(g.textLower, kws)) continue;
          if (state.status && !g.items.some((it) => { const st = getStatus('copy:' + it.url); return state.status === 'pending' ? !st : st === state.status; })) continue;
          if (q && !g.textLower.includes(q) && !g.items.some((x) => x.topper.toLowerCase().includes(q))) continue;
          hits.push(g);
        }
        total = hits.length;
        const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
        if (state.page > totalPages) state.page = totalPages;
        const slice = hits.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
        shown = slice.length;
        for (const g of slice) {
          const list = el('ul', { class: 'sublist' }, g.items.map((it) => {
            const key = 'copy:' + it.url;
            return el('li', { class: 'sublist-item' }, [
              el('div', { class: 'sublist-text' }, [
                el('div', { text: it.topper + (it.air ? ' (AIR ' + it.air + ')' : '') + (it.year ? ' · ' + it.year : '') }),
                el('div', { class: 'sublist-meta', text: (it.paper || 'GS') + ' · ' + (it.source || 'Archive') + ' · p.' + (it.page || 1) }),
                isLegacyVision(it.url) ? el('div', { class: 'origin-note', text: 'Legacy S3 link (HTTP 403) — use archive search fallback.' }) : null,
              ]),
              el('div', { class: 'card-actions' }, [
                ...statusBtns(key),
                el('button', { type: 'button', class: 'btn btn-primary', text: 'Open p.' + (it.page || 1), onClick: () => openPreview({ key, title: it.topper + ' — ' + (it.paper || 'GS'), subtitle: g.text.slice(0, 140), url: it.url, page: it.page }) }),
              ]),
            ]);
          }));
          area.appendChild(el('article', { class: 'card' }, [
            el('div', { class: 'card-meta', text: g.items.length + ' topper ' + (g.items.length === 1 ? 'attempt' : 'attempts') + ' · ' + (g.papers.join(', ') || 'GS') }),
            el('h3', { class: 'card-title', text: g.text }),
            el('details', { class: 'expander', open: g.items.length <= 3 }, [el('summary', { text: 'Compare all ' + g.items.length + ' topper copies' }), list]),
          ]));
        }
      } else if (state.mode === 'allq') {
        const hits = [];
        for (const r of state.allRows) {
          if (state.paper && r.paper !== state.paper) continue;
          if (state.extra && String(r.year) !== state.extra) continue;
          if (kws && !matchesTopicKw(r.qLower, kws)) continue;
          const st = getStatus('copy:' + r.u);
          if (state.status === 'done' && st !== 'done') continue;
          if (state.status === 'review' && st !== 'review') continue;
          if (state.status === 'pending' && st) continue;
          if (q && !r.qLower.includes(q) && !(r.topper + ' ' + r.source + ' ' + r.paper).toLowerCase().includes(q)) continue;
          hits.push(r);
        }
        total = hits.length;
        const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
        if (state.page > totalPages) state.page = totalPages;
        const slice = hits.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
        shown = slice.length;
        for (const r of slice) {
          const key = 'copy:' + r.u;
          const st = getStatus(key);
          area.appendChild(el('article', { class: 'card' + (st ? ' is-' + st : '') }, [
            el('div', { class: 'card-top' }, [
              el('div', { class: 'card-main' }, [
                el('div', { class: 'card-meta', text: [r.paper || 'GS', r.topper, r.air ? 'AIR ' + r.air : '', r.year || '', r.source || '', 'p.' + (r.page || 1)].filter(Boolean).join(' · ') }),
                el('h3', { class: 'card-title', text: r.qt }),
                isLegacyVision(r.u) ? el('p', { class: 'origin-note', text: 'Legacy S3 link (HTTP 403) — use archive search fallback.' }) : null,
              ]),
              el('div', { class: 'card-actions' }, [
                ...statusBtns(key),
                el('button', { type: 'button', class: 'btn btn-primary', text: 'Read p.' + (r.page || 1), onClick: () => openPreview({ key, title: r.topper + ' — ' + (r.paper || 'GS'), subtitle: r.qt.slice(0, 140), url: r.u, page: r.page }) }),
              ]),
            ]),
          ]));
        }
      } else {
        const hits = [];
        for (const t of state.toppersList) {
          if (state.extra && String(t.year) !== state.extra) continue;
          const fCopies = t.copies.filter((c) => {
            if (state.paper && c[0] !== state.paper) return false;
            const st = getStatus('copy:' + c[2]);
            if (state.status === 'done' && st !== 'done') return false;
            if (state.status === 'review' && st !== 'review') return false;
            if (state.status === 'pending' && st) return false;
            return true;
          });
          if (!fCopies.length) continue;
          if (q && !(t.name + ' AIR ' + t.air + ' ' + t.year).toLowerCase().includes(q) && !fCopies.some((c) => (c[0] + ' ' + c[1]).toLowerCase().includes(q))) continue;
          hits.push({ ...t, fCopies });
        }
        total = hits.length;
        const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
        if (state.page > totalPages) state.page = totalPages;
        const slice = hits.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
        shown = slice.length;
        for (const t of slice) {
          area.appendChild(el('article', { class: 'card' }, [
            el('div', { class: 'card-meta', text: [t.year || '', t.air ? 'AIR ' + t.air : '', t.fCopies.length + ' booklets'].filter(Boolean).join(' · ') }),
            el('h3', { class: 'card-title', text: t.name }),
            el('ul', { class: 'sublist' }, t.fCopies.map((c) => {
              const key = 'copy:' + c[2];
              return el('li', { class: 'sublist-item' }, [
                el('div', { class: 'sublist-text' }, [
                  el('div', { text: (c[0] || 'GS') + ' · ' + (c[1] || 'Source') + (c[3] ? ' · ' + c[3] + ' Qs' : ' · Link only') }),
                  isLegacyVision(c[2]) ? el('div', { class: 'origin-note', text: 'Legacy S3 link (HTTP 403) — use archive search fallback.' }) : null,
                ]),
                el('div', { class: 'card-actions' }, [
                  ...statusBtns(key),
                  el('button', { type: 'button', class: 'btn btn-primary', text: 'Open', onClick: () => openPreview({ key, title: t.name + ' — ' + (c[0] || 'GS'), subtitle: (c[1] || '') + (t.year ? ' · ' + t.year : ''), url: c[2], page: 1 }) }),
                ]),
              ]);
            })),
          ]));
        }
      }

      if (!shown) area.appendChild(el('div', { class: 'state-box', text: 'No topper entries match your current filters.' }));
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      const startNum = total === 0 ? 0 : (state.page - 1) * PAGE_SIZE + 1;
      const endNum = total === 0 ? 0 : Math.min(total, startNum + shown - 1);
      dom.resultsMeta.textContent = total === 0 ? 'No matching entries.' : 'Showing ' + startNum.toLocaleString() + '–' + endNum.toLocaleString() + ' of ' + total.toLocaleString() + ' results (Page ' + state.page + ' of ' + totalPages + ')';
      dom.pagBar.hidden = total <= PAGE_SIZE;
      if (!dom.pagBar.hidden) {
        dom.pagBar.textContent = '';
        dom.pagBar.appendChild(el('button', { type: 'button', class: 'btn', text: 'Prev', disabled: state.page <= 1, onClick: () => { state.page--; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }));
        dom.pagBar.appendChild(el('span', { class: 'page-info', text: 'Page ' + state.page.toLocaleString() + ' of ' + totalPages.toLocaleString() }));
        dom.pagBar.appendChild(el('button', { type: 'button', class: 'btn', text: 'Next', disabled: state.page >= totalPages, onClick: () => { state.page++; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }));
      }
    }

    function showErrorBox(err) {
      dom.resultsMeta.textContent = 'Data files could not be loaded';
      dom.area.textContent = '';
      dom.area.appendChild(el('div', { class: 'state-box' }, [
        el('div', { text: 'Make sure data/topperscopy-copies.json, data/topperscopy-questions.json, and data/topperscopy-syllabus.json exist next to toppers.html.' }),
        el('div', { class: 'card-meta', style: 'margin-top:0.5rem;', text: String(err && err.message || '') }),
        el('div', { class: 'btn-row' }, [
          el('button', { type: 'button', class: 'btn btn-primary', text: 'Retry Loading', onClick: () => initData() }),
          el('button', { type: 'button', class: 'btn', text: 'Clear Cache & Retry', onClick: async () => { try { if (typeof caches !== 'undefined') await caches.delete(DATA_CACHE_NAME); } catch {} initData(); } }),
        ]),
      ]));
    }

    async function initData() {
      for (const f of loaderState) { f.status = 'pending'; f.received = 0; }
      updateLoaderUi('Starting parallel archive download…');
      try {
        const [copies, syllabus, questions] = await Promise.all([
          loadFile(loaderState[0]),
          loadFile(loaderState[1]).catch(() => null),
          loadFile(loaderState[2]),
        ]);
        state.copies = copies;
        state.syllabus = syllabus;
        state.questions = questions;
        await buildIndexes();
        render();
      } catch (err) {
        showErrorBox(err);
      }
    }

    function applyTheme(mode) {
      document.documentElement.setAttribute('data-theme', mode);
      try { localStorage.setItem(THEME_KEY, mode); } catch {}
      dom.btnTheme.textContent = mode === 'dark' ? 'Light Mode' : 'Dark Mode';
    }

    function collectExport() {
      const out = { exportedAt: new Date().toISOString(), [TOPPERS_KEY]: state.progress, [GS_KEY]: readJson(GS_KEY, {}) };
      try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && (k.startsWith('pre-') || k.startsWith('soc-'))) out[k] = localStorage.getItem(k); } } catch {}
      return out;
    }
    function mergeImport(data) {
      if (!data || typeof data !== 'object') return;
      if (data[TOPPERS_KEY]) { state.progress = { ...state.progress, ...data[TOPPERS_KEY] }; writeJson(TOPPERS_KEY, state.progress); }
      if (data[GS_KEY]) writeJson(GS_KEY, { ...readJson(GS_KEY, {}), ...data[GS_KEY] });
      updateCounts(); render();
    }

    for (const tab of document.querySelectorAll('.mode-tab')) {
      tab.addEventListener('click', () => {
        state.mode = tab.dataset.mode; state.extra = ''; state.page = 1;
        for (const t of document.querySelectorAll('.mode-tab')) {
          const act = t === tab; t.classList.toggle('is-active', act); t.setAttribute('aria-selected', act ? 'true' : 'false');
        }
        populateExtraDropdown(); render();
      });
    }
    let stTimer = null;
    dom.filterQ.addEventListener('input', () => { clearTimeout(stTimer); stTimer = setTimeout(() => { state.q = dom.filterQ.value; state.page = 1; render(); }, 180); });
    dom.filterPaper.addEventListener('change', () => { state.paper = dom.filterPaper.value; populateSyllabusDropdown(); state.page = 1; render(); });
    dom.filterTopic.addEventListener('change', () => { state.topicId = dom.filterTopic.value; state.page = 1; render(); });
    dom.filterExtra.addEventListener('change', () => { state.extra = dom.filterExtra.value; state.page = 1; render(); });
    dom.filterStatus.addEventListener('change', () => { state.status = dom.filterStatus.value; state.page = 1; render(); });
    document.getElementById('btn-reset').addEventListener('click', () => {
      state.q = ''; state.paper = ''; state.topicId = ''; state.extra = ''; state.status = ''; state.page = 1;
      dom.filterQ.value = ''; dom.filterPaper.value = ''; populateSyllabusDropdown(); dom.filterExtra.value = ''; dom.filterStatus.value = ''; render();
    });
    document.getElementById('btn-reload-cache').addEventListener('click', async () => {
      try { if (typeof caches !== 'undefined') await caches.delete(DATA_CACHE_NAME); } catch {}
      initData();
    });

    dom.pdfPrev.addEventListener('click', () => renderPdfPage(state.preview.page - 1));
    dom.pdfNext.addEventListener('click', () => renderPdfPage(state.preview.page + 1));
    dom.pdfPageInput.addEventListener('change', () => renderPdfPage(dom.pdfPageInput.value));
    dom.pdfZoomOut.addEventListener('click', () => { state.preview.scale = Math.max(0.75, state.preview.scale - 0.2); renderPdfPage(state.preview.page); });
    dom.pdfZoomIn.addEventListener('click', () => { state.preview.scale = Math.min(2.5, state.preview.scale + 0.2); renderPdfPage(state.preview.page); });
    dom.pdfSwitchNative.addEventListener('click', () => {
      const target = withPage(state.preview.url, state.preview.page);
      showFallbackView({ url: state.preview.url, page: state.preview.page, title: state.preview.title, subtitle: state.preview.subtitle }, '', target);
    });
    dom.previewDone.addEventListener('click', () => setStatus(state.preview.key, 'done'));
    dom.previewReview.addEventListener('click', () => setStatus(state.preview.key, 'review'));
    document.getElementById('preview-close').addEventListener('click', closePreview);
    dom.previewModal.addEventListener('click', (e) => { if (e.target === dom.previewModal) closePreview(); });

    document.getElementById('btn-open-sync').addEventListener('click', () => {
      dom.syncUrl.value = localStorage.getItem(SYNC_URL_KEY) || '';
      dom.syncToken.value = localStorage.getItem(SYNC_TOKEN_KEY) || '';
      dom.syncFeedback.textContent = '';
      dom.syncModal.hidden = false;
    });
    document.getElementById('sync-close').addEventListener('click', () => { dom.syncModal.hidden = true; });
    dom.syncModal.addEventListener('click', (e) => { if (e.target === dom.syncModal) dom.syncModal.hidden = true; });
    document.getElementById('btn-export').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(collectExport(), null, 2)], { type: 'application/json' });
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = u; a.download = 'bharatprep-progress-' + today() + '.json';
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
      showToast('Exported progress JSON.');
    });
    document.getElementById('input-import').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      try { mergeImport(JSON.parse(await f.text())); dom.syncFeedback.textContent = 'Progress imported.'; }
      catch { dom.syncFeedback.textContent = 'Invalid JSON file.'; }
      e.target.value = '';
    });
    document.getElementById('btn-push').addEventListener('click', async () => {
      const url = safeUrl(dom.syncUrl.value), token = dom.syncToken.value.trim();
      if (!url || !url.startsWith('https://script.google.com/')) { dom.syncFeedback.textContent = 'Enter a valid Apps Script /exec URL.'; return; }
      localStorage.setItem(SYNC_URL_KEY, url); localStorage.setItem(SYNC_TOKEN_KEY, token);
      dom.syncFeedback.textContent = 'Pushing…';
      try {
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'save', token, data: collectExport() }) });
        const j = await res.json().catch(() => ({}));
        if (!res.ok || j.ok === false) throw new Error(j.error || ('HTTP ' + res.status));
        dom.syncFeedback.textContent = 'Progress pushed to Google Sheet.';
      } catch (err) { dom.syncFeedback.textContent = 'Push failed: ' + (err.message || err); }
    });
    document.getElementById('btn-pull').addEventListener('click', async () => {
      const url = safeUrl(dom.syncUrl.value), token = dom.syncToken.value.trim();
      if (!url || !url.startsWith('https://script.google.com/')) { dom.syncFeedback.textContent = 'Enter your Apps Script URL first.'; return; }
      dom.syncFeedback.textContent = 'Pulling…';
      try {
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'load', token }) });
        const j = await res.json();
        if (j && j.ok === false) throw new Error(j.error || 'Sync failed');
        mergeImport(j.data || j.progress || j);
        dom.syncFeedback.textContent = 'Progress pulled and merged.';
      } catch (err) { dom.syncFeedback.textContent = 'Pull failed: ' + (err.message || err); }
    });
    document.getElementById('btn-disconnect').addEventListener('click', () => {
      localStorage.removeItem(SYNC_URL_KEY); localStorage.removeItem(SYNC_TOKEN_KEY);
      dom.syncUrl.value = ''; dom.syncToken.value = ''; dom.syncFeedback.textContent = 'Disconnected.';
    });
    dom.btnTheme.addEventListener('click', () => applyTheme((document.documentElement.getAttribute('data-theme') || 'light') === 'dark' ? 'light' : 'dark'));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { if (!dom.previewModal.hidden) closePreview(); if (!dom.syncModal.hidden) dom.syncModal.hidden = true; }
      if (!dom.previewModal.hidden && state.preview.usingPdfJs && document.activeElement !== dom.pdfPageInput) {
        if (e.key === 'ArrowLeft') renderPdfPage(state.preview.page - 1);
        if (e.key === 'ArrowRight') renderPdfPage(state.preview.page + 1);
      }
    });

    applyTheme((() => { try { return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; } })());
    updateCounts();
    initData();
  })();
  </script>
</body>
</html>
`;
}
