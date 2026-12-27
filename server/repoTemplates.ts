export function buildLandingHtml(): string {
  return `<!doctype html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>CivilsAtlas — Open UPSC Topper Copies &amp; Study Archive</title>
  <meta name="description" content="The open atlas of UPSC Mains topper answer copies, GS Bank, Essay Sheet, Optional Subjects, Sociology index, and Prelims PYQ practice — zero login, zero paywall.">
  <meta property="og:title" content="CivilsAtlas — Open UPSC Study Archive">
  <meta property="og:description" content="Search 117,000+ topper questions, 10,279 GS prompts, 306 essays, 1,644 optional booklets, 5,531 sociology questions, and Prelims PYQs.">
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
      --accent-fg: #ffffff;
      --font-sans: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
      --font-display: "Fraunces", Georgia, serif;
      --font-mono: "IBM Plex Mono", ui-monospace, monospace;
      --radius: 10px;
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
      --accent-fg: #0b1220;
    }
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; background: var(--bg-canvas); color: var(--text-primary);
      font-family: var(--font-sans); line-height: 1.5; -webkit-font-smoothing: antialiased;
    }
    .header {
      position: sticky; top: 0; z-index: 40;
      background: var(--bg-surface); border-bottom: 1px solid var(--border-hairline);
    }
    .header-inner {
      max-width: 1240px; margin: 0 auto; padding: 0.85rem 1.25rem;
      display: flex; align-items: center; justify-content: space-between; gap: 1.5rem;
    }
    .brand {
      font-family: var(--font-display); font-size: 1.25rem; font-weight: 600;
      letter-spacing: -0.02em; color: var(--text-primary); text-decoration: none; white-space: nowrap;
    }
    .nav { display: flex; align-items: center; gap: 1.4rem; overflow-x: auto; }
    .nav a {
      color: var(--text-secondary); text-decoration: none; font-size: 0.88rem;
      font-weight: 500; white-space: nowrap; transition: color 150ms ease;
    }
    .nav a:hover { color: var(--accent); }
    .btn {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 0.55rem 1.1rem; border-radius: 7px; font-size: 0.86rem; font-weight: 600;
      text-decoration: none; white-space: nowrap; cursor: pointer; border: 1px solid transparent;
      transition: background 150ms ease, border-color 150ms ease;
    }
    .btn-primary { background: var(--accent); color: var(--accent-fg); }
    .btn-primary:hover { background: var(--accent-hover); }
    .btn-outline { background: var(--bg-surface); border-color: var(--border-hairline); color: var(--text-primary); }
    .btn-outline:hover { border-color: var(--border-strong); }
    .shell { max-width: 1240px; margin: 0 auto; padding: clamp(2rem, 5vw, 4rem) 1.25rem; }
    .hero {
      max-width: 780px;
      padding-bottom: 2.5rem;
      border-bottom: 1px solid var(--border-hairline);
    }
    .hero-kicker {
      font-size: 0.84rem; color: var(--text-muted); margin-bottom: 0.85rem;
    }
    .hero h1 {
      margin: 0; font-family: var(--font-display); font-weight: 600;
      font-size: clamp(2.25rem, 4.8vw, 3.6rem); line-height: 1.08;
      letter-spacing: -0.025em; text-wrap: balance;
    }
    .hero p {
      margin: 1.2rem 0 0; max-width: 62ch; color: var(--text-secondary);
      font-size: 1.05rem; line-height: 1.6;
    }
    .hero-actions { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.8rem; }
    .stats {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1.25rem;
      margin-top: 2rem; padding: 1.25rem 1.5rem;
      background: var(--bg-surface); border: 1px solid var(--border-hairline); border-radius: var(--radius);
    }
    .stat-num { font-family: var(--font-mono); font-size: 1.6rem; font-weight: 500; font-variant-numeric: tabular-nums; }
    .stat-label { font-size: 0.8rem; color: var(--text-muted); margin-top: 0.15rem; }
    .section-head { margin: 3rem 0 1.25rem; }
    .section-head h2 { margin: 0; font-family: var(--font-display); font-size: 1.75rem; font-weight: 600; }
    .section-head p { margin: 0.35rem 0 0; color: var(--text-secondary); font-size: 0.94rem; }
    .bento {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem;
    }
    .card {
      background: var(--bg-surface); border: 1px solid var(--border-hairline);
      border-radius: var(--radius); padding: 1.5rem; text-decoration: none; color: inherit;
      display: flex; flex-direction: column; justify-content: space-between; gap: 1rem;
      transition: border-color 150ms ease, transform 150ms ease;
    }
    .card:hover { border-color: var(--accent); transform: translateY(-1px); }
    .card.wide { grid-column: span 2; }
    .card-meta { font-family: var(--font-mono); font-size: 0.76rem; color: var(--text-muted); }
    .card h3 { margin: 0.35rem 0 0; font-size: 1.15rem; font-weight: 600; }
    .card p { margin: 0.45rem 0 0; color: var(--text-secondary); font-size: 0.9rem; line-height: 1.55; }
    .card-link { font-size: 0.84rem; font-weight: 600; color: var(--accent); }
    .footer {
      border-top: 1px solid var(--border-hairline); background: var(--bg-surface);
      padding: 1.5rem 1.25rem; margin-top: 3.5rem; font-size: 0.82rem; color: var(--text-muted);
    }
    .footer-inner {
      max-width: 1240px; margin: 0 auto; display: flex; flex-wrap: wrap;
      justify-content: space-between; gap: 1rem;
    }
    @media (max-width: 900px) {
      .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .bento { grid-template-columns: 1fr; }
      .card.wide { grid-column: span 1; }
      .nav { display: none; }
    }
  </style>
</head>
<body>
  <header class="header">
    <div class="header-inner">
      <a class="brand" href="./index.html">CivilsAtlas</a>
      <nav class="nav" aria-label="Archive modules">
        <a href="./toppers.html">Toppers</a>
        <a href="./gs.html">GS Bank</a>
        <a href="./essay.html">Essay</a>
        <a href="./optionals.html">Optionals</a>
        <a href="./sociology.html">Sociology</a>
        <a href="./prelims/index.html">Prelims</a>
      </nav>
      <a class="btn btn-primary" href="./toppers.html">Open Toppers</a>
    </div>
  </header>

  <main class="shell">
    <section class="hero">
      <div class="hero-kicker">Open UPSC CSE Study Archive · Zero login · Local &amp; Google Sheets progress sync</div>
      <h1>Every topper answer copy, mapped to its exact page.</h1>
      <p>CivilsAtlas brings together 117,288 extracted UPSC topper questions, 10,279 GS Bank prompts, 306 Essays, 1,644 Optional booklets, 5,531 Sociology questions, and interactive Prelims PYQs in one fast, open workspace.</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="./toppers.html">Explore Toppers Archive</a>
        <a class="btn btn-outline" href="./prelims/index.html">Practice Prelims PYQs</a>
      </div>
    </section>

    <section class="stats" aria-label="Archive scale">
      <div><div class="stat-num">117,288</div><div class="stat-label">Extracted topper questions</div></div>
      <div><div class="stat-num">10,279</div><div class="stat-label">GS Bank prompts &amp; 974 PYQs</div></div>
      <div><div class="stat-num">1,644</div><div class="stat-label">Optional booklets (14 subjects)</div></div>
      <div><div class="stat-num">5,531</div><div class="stat-label">Sociology optional questions</div></div>
    </section>

    <div class="section-head">
      <h2>Archive Modules</h2>
      <p>Open any module directly. Progress saves automatically in your browser and exports cleanly to JSON or Google Sheets.</p>
    </div>

    <section class="bento">
      <a class="card wide" href="./toppers.html">
        <div>
          <div class="card-meta">1,952 toppers · 11,157 booklets · GS I–IV &amp; Essay</div>
          <h3>01. Topper Answer Copies &amp; Questions</h3>
          <p>Parallel dataset loading with live progress bars, side-by-side comparison of multiple toppers on the same prompt, syllabus filtering, and exact-page PDF.js rendering where publisher CORS allows.</p>
        </div>
        <span class="card-link">Open Toppers Archive →</span>
      </a>
      <a class="card" href="./gs.html">
        <div>
          <div class="card-meta">10,279 prompts · 974 PYQs</div>
          <h3>02. GS Bank</h3>
          <p>Search curated GS I–IV questions, model excerpts, and UPSC Mains PYQs with direct booklet page links.</p>
        </div>
        <span class="card-link">Browse GS Bank →</span>
      </a>
      <a class="card" href="./essay.html">
        <div>
          <div class="card-meta">306 booklets · 96 PYQs</div>
          <h3>03. Essay Topper Sheet</h3>
          <p>Handwritten and typed topper essay copies paired with similar-topic matches and past UPSC essay prompts.</p>
        </div>
        <span class="card-link">Open Essay Sheet →</span>
      </a>
      <a class="card" href="./optionals.html">
        <div>
          <div class="card-meta">14 subjects · 1,644 booklets</div>
          <h3>04. Optional Subjects</h3>
          <p>Explore topper answer scripts across Sociology, PSIR, Geography, History, Anthropology, Maths, Law, and more.</p>
        </div>
        <span class="card-link">Browse Optionals →</span>
      </a>
      <a class="card" href="./sociology.html">
        <div>
          <div class="card-meta">415 Drive PDFs · 5,531 questions</div>
          <h3>05. Sociology Optional</h3>
          <p>Deep indexed Sociology Paper I &amp; II question bank with thinker tags and direct Drive PDF page links.</p>
        </div>
        <span class="card-link">Open Sociology Index →</span>
      </a>
      <a class="card wide" href="./prelims/index.html">
        <div>
          <div class="card-meta">Interactive MCQ Practice · Streaks &amp; Heatmap</div>
          <h3>06. Prelims PYQ Practice</h3>
          <p>Responsive self-contained MCQ practice suite with topic filters, timed attempts, answer explanations, and offline-ready local progress tracking.</p>
        </div>
        <span class="card-link">Start Prelims Practice →</span>
      </a>
    </section>
  </main>

  <footer class="footer">
    <div class="footer-inner">
      <span>CivilsAtlas — Open UPSC Study Archive</span>
      <span>Legacy cdn.visionias.in S3 links return HTTP 403 and provide archive search fallbacks.</span>
    </div>
  </footer>
  <script>
    try {
      if (localStorage.getItem('mainsprep-theme') === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
      }
    } catch {}
  </script>
</body>
</html>
`;
}

export function build404Html(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Redirecting — CivilsAtlas</title>
  <script>
    (function () {
      var p = window.location.pathname || '/';
      var routes = [
        ['/toppers', 'toppers.html'],
        ['/gs', 'gs.html'],
        ['/essay', 'essay.html'],
        ['/optionals', 'optionals.html'],
        ['/sociology', 'sociology.html'],
        ['/prelims', 'prelims/index.html']
      ];
      var parts = p.split('/').filter(Boolean);
      var last = parts.length ? '/' + parts[parts.length - 1].toLowerCase() : '';
      var baseParts = parts.slice();
      var target = 'index.html';
      for (var i = 0; i < routes.length; i++) {
        if (last === routes[i][0] || last === routes[i][0] + '.html') {
          baseParts.pop();
          target = routes[i][1];
          break;
        }
      }
      var prefix = baseParts.length ? '/' + baseParts.join('/') + '/' : '/';
      if (target === 'index.html' && parts.length >= 2) {
        prefix = '/' + parts[0] + '/';
      }
      window.location.replace(prefix + target + window.location.search + window.location.hash);
    })();
  </script>
</head>
<body style="font-family:system-ui,sans-serif;padding:2rem;color:#333;">
  Redirecting to <a href="./index.html">CivilsAtlas</a>…
</body>
</html>
`;
}

export function buildReadmeMd(): string {
  return `# CivilsAtlas — Open UPSC Study Archive (Updated V2)

Zero-build, open-access static archive containing **all V2 public datasets** (zero login, zero encrypted files, zero private keys).

## What Was Fixed in This Release
- **Brand Upgrade**: Renamed from BharatPrep Open to **CivilsAtlas** with a dedicated editorial landing page (\`index.html\`).
- **Parallel Live Loading (\`toppers.html\`)**: Fetches \`topperscopy-copies.json\`, \`topperscopy-syllabus.json\`, and \`topperscopy-questions.json\` in parallel with a spinner, overall progress bar, and per-file transfer table (fixes gzip/missing \`Content-Length\` stalling).
- **Exact-Page PDF Viewing (\`toppers.html\`)**: Loads PDF.js dynamically to jump straight to the exact answer page on CORS-enabled hosts, adds Prev/Next/Page input/Zoom controls, explains Google Drive \`#page=N\` limitations, and surfaces legacy HTTP 403 \`cdn.visionias.in\` fallbacks.
- **Complete V2 Folder**: Includes every page and dataset in one cohesive repo.

## Files Included
- \`index.html\` — Dedicated CivilsAtlas landing page
- \`toppers.html\` — Patched Toppers Archive (117,288 questions, 1,952 toppers, 11,157 booklets)
- \`gs.html\` — GS Bank (10,279 prompts + 974 UPSC PYQs)
- \`essay.html\` — Essay Topper Sheet (306 booklets + 96 PYQs)
- \`optionals.html\` — Optional Subjects (1,644 booklets, 14 subjects)
- \`sociology.html\` — Sociology Optional (5,531 questions, 415 Drive PDFs)
- \`prelims/index.html\` — Interactive Prelims PYQ MCQ Practice
- \`app.js\`, \`styles.css\`, \`404.html\` — Shared assets & GitHub Pages fallback routing
- \`data/*.json\` — All 8 unencrypted JSON datasets
`;
}
