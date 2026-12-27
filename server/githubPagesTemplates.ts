/**
 * Standalone static HTML templates for GitHub Pages deployment (zero backend server required).
 * Reads ./data/*.json directly in the browser with full question search and cascading
 * Paper / Theme / Sub-theme / Topic filtering for Sociology and Optional Subjects.
 */

export function buildStaticSociologyHtml(): string {
  return `<!doctype html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Sociology Optional Index — CivilsAtlas</title>
  <meta name="description" content="Search 5,531 Sociology optional questions across 415 Drive booklets by Paper, Theme, Sub-theme, Topic, and Thinker.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=IBM+Plex+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-canvas: #f5f3ee; --bg-surface: #fdfcfa; --bg-subtle: #ebe7de;
      --text-primary: #181b21; --text-secondary: #4a5160; --text-muted: #687080;
      --border: #dfd9cc; --border-strong: #c7bfae; --accent: #1c3f87; --accent-fg: #fff;
      --font-sans: "Plus Jakarta Sans", system-ui, sans-serif;
      --font-display: "Fraunces", Georgia, serif;
      --font-mono: "IBM Plex Mono", ui-monospace, monospace;
    }
    html[data-theme="dark"] {
      --bg-canvas: #0e1116; --bg-surface: #151922; --bg-subtle: #1e2430;
      --text-primary: #edf0f5; --text-secondary: #c0c7d4; --text-muted: #8b95a7;
      --border: #28303d; --border-strong: #394456; --accent: #6ea2ff; --accent-fg: #0b1220;
    }
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; font-family: var(--font-sans); background: var(--bg-canvas); color: var(--text-primary); line-height: 1.5; }
    header { position: sticky; top: 0; z-index: 30; background: var(--bg-surface); border-bottom: 1px solid var(--border); }
    .hdr { max-width: 1280px; margin: 0 auto; padding: 0.75rem 1.25rem; display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
    .brand { font-family: var(--font-display); font-size: 1.25rem; font-weight: 600; color: var(--text-primary); text-decoration: none; }
    nav { display: flex; gap: 1rem; overflow-x: auto; font-size: 0.85rem; }
    nav a { color: var(--text-secondary); text-decoration: none; white-space: nowrap; font-weight: 500; }
    nav a:hover, nav a.active { color: var(--accent); }
    main { max-width: 1280px; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; }
    h1 { font-family: var(--font-display); font-size: 1.75rem; margin: 0; }
    .sub { color: var(--text-secondary); font-size: 0.9rem; margin: 0.3rem 0 1.25rem; }
    .panel { background: var(--bg-surface); border: 1px solid var(--border); border-radius: 10px; padding: 0.9rem; display: grid; gap: 0.65rem; }
    .row4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.6rem; }
    .row3 { display: grid; grid-template-columns: 1fr 1fr auto; gap: 0.6rem; }
    input, select, button { font-family: inherit; font-size: 0.84rem; border-radius: 6px; border: 1px solid var(--border); background: var(--bg-canvas); color: var(--text-primary); padding: 0.52rem 0.7rem; }
    input[type="search"] { width: 100%; }
    button { cursor: pointer; }
    .btn-primary { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); font-weight: 600; text-decoration: none; padding: 0.48rem 0.85rem; border-radius: 6px; font-size: 0.8rem; white-space: nowrap; display: inline-block; }
    .meta { margin: 1rem 0 0.75rem; font-family: var(--font-mono); font-size: 0.78rem; color: var(--text-muted); display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem; }
    .list { display: grid; gap: 0.75rem; }
    .card { background: var(--bg-surface); border: 1px solid var(--border); border-radius: 10px; padding: 1rem 1.15rem; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 1rem; align-items: flex-start; }
    .card-body { flex: 1 1 320px; min-width: 0; }
    .path { font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-muted); }
    .q { margin: 0.35rem 0 0; font-size: 0.98rem; font-weight: 600; line-height: 1.4; }
    .topic { margin: 0.3rem 0 0; font-size: 0.78rem; font-weight: 600; color: var(--accent); }
    .exc { margin: 0.45rem 0 0; font-size: 0.85rem; color: var(--text-secondary); }
    .thinkers { margin: 0.35rem 0 0; font-size: 0.76rem; color: var(--text-muted); }
    .pager { display: flex; justify-content: center; align-items: center; gap: 0.8rem; margin-top: 1.25rem; font-family: var(--font-mono); font-size: 0.8rem; }
    .status { background: var(--bg-surface); border: 1px solid var(--border); border-radius: 10px; padding: 1.5rem; color: var(--text-secondary); font-size: 0.9rem; }
    @media (max-width: 900px) { .row4, .row3 { grid-template-columns: 1fr 1fr; } }
    @media (max-width: 560px) { .row4, .row3 { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <header>
    <div class="hdr">
      <a class="brand" href="./index.html">CivilsAtlas</a>
      <nav>
        <a href="./index.html">Home</a>
        <a href="./toppers.html">Toppers</a>
        <a href="./gs.html">GS Bank</a>
        <a href="./essay.html">Essay</a>
        <a href="./optionals.html">Optionals</a>
        <a class="active" href="./sociology.html">Sociology</a>
        <a href="./prelims/index.html">Prelims</a>
      </nav>
      <button id="themeBtn" type="button" aria-label="Toggle theme">Theme</button>
    </div>
  </header>
  <main>
    <h1>Sociology Optional Index</h1>
    <p class="sub" id="subtitle">Loading 5,531 questions across 415 Drive booklets…</p>

    <section class="panel" id="filters" hidden>
      <input id="qInput" type="search" placeholder="Search question, thinker, concept, or excerpt (e.g. anomie, Sanskritisation, caste, Marx)…">
      <div class="row4">
        <select id="paperSel" aria-label="Paper"><option value="">All Papers</option></select>
        <select id="themeSel" aria-label="Theme"><option value="">All Themes</option></select>
        <select id="subSel" aria-label="Sub-theme"><option value="">All Sub-themes</option></select>
        <select id="topicSel" aria-label="Topic" disabled><option value="">Pick Sub-theme for Topics</option></select>
      </div>
      <div class="row3">
        <select id="thinkerSel" aria-label="Thinker"><option value="">All Thinkers</option></select>
        <select id="fileSel" aria-label="Booklet"><option value="">All Booklets</option></select>
        <button id="clearBtn" type="button">Clear Filters</button>
      </div>
    </section>

    <div class="meta" id="metaRow" hidden>
      <span id="countText"></span>
      <span id="crumbText"></span>
    </div>
    <div id="statusBox" class="status">Loading ./data/sociology-excel-data.json…</div>
    <div id="list" class="list"></div>
    <div id="pager" class="pager" hidden>
      <button id="prevBtn" type="button">Prev</button>
      <span id="pageText"></span>
      <button id="nextBtn" type="button">Next</button>
    </div>
  </main>

  <script>
  (function () {
    const THEME_KEY = 'mainsprep-theme';
    function applyTheme(t) { document.documentElement.setAttribute('data-theme', t); }
    try { applyTheme(localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'); } catch {}
    document.getElementById('themeBtn').onclick = () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch {}
    };

    const PAGE_SIZE = 30;
    let items = [], taxonomy = {}, page = 1, filtered = [];
    const el = (id) => document.getElementById(id);

    function esc(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function parseHierarchy(raw) {
      const cleaned = String(raw || '').replace(/\\s+/g, ' ').trim();
      if (!cleaned) return { paper: 'General', theme: 'General', subTheme: 'General', subTopic: '' };
      const m = cleaned.match(/^Paper\\s*[–—-]*\\s*(I{1,2}|1|2)\\s*[:\\-–—]\\s*(.+)$/i);
      const paper = m ? ('Paper ' + (m[1].toUpperCase() === 'II' || m[1] === '2' ? 'II' : 'I'))
        : (/\\bpaper\\s*[–—-]?\\s*ii\\b/i.test(cleaned) ? 'Paper II' : (/\\bpaper\\s*[–—-]?\\s*i\\b/i.test(cleaned) ? 'Paper I' : 'General'));
      const body = (m ? m[2] : cleaned).trim();
      const ns = body.match(/^(.+?)\\s*[-–—]\\s*(\\d+\\.\\d+\\.?\\s*.+)$/);
      let rawTheme = '', rawSub = '';
      if (ns) { rawTheme = ns[1].trim(); rawSub = ns[2].trim(); }
      else { const ps = body.split(/\\s+[-–—]\\s+/); rawTheme = ps[0].trim(); rawSub = ps.slice(1).join(' – ').trim(); }
      const theme = rawTheme.replace(/^\\d+\\.\\s*/, '').replace(/\\s*[–—-]\\s*The Discipline$/i, ' – The Discipline').trim() || 'General';
      const canonicalTheme = theme.toLowerCase() === 'sociology' ? 'Sociology – The Discipline' : theme;
      let subTheme = rawSub || canonicalTheme, subTopic = '';
      const sp = rawSub.split(/\\s*[–—]\\s+/);
      if (sp.length >= 2) { subTheme = sp[0].trim(); subTopic = sp.slice(1).join(' – ').trim().slice(0, 96); }
      else if (subTheme.length > 88) { subTopic = subTheme; subTheme = subTheme.slice(0, 84).trim() + '…'; }
      return { paper, theme: canonicalTheme, subTheme: subTheme || canonicalTheme, subTopic };
    }

    function extractThinkers(raw) {
      const out = new Set();
      const rx = /Thinker\\s*:\\s*([^},;\\n]+)/gi;
      let m;
      while ((m = rx.exec(String(raw || ''))) !== null) {
        const c = m[1].replace(/\\b(Concept|Book)\\b.*$/i, '').replace(/[{}[\\]]/g, '').replace(/\\s+/g, ' ').trim();
        if (c.length >= 3 && c.length <= 40) out.add(c);
      }
      return [...out].slice(0, 8);
    }

    function fillSelect(sel, defaultLabel, opts) {
      const prev = sel.value;
      sel.innerHTML = '<option value="">' + esc(defaultLabel) + '</option>' +
        opts.map((o) => '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>').join('');
      if (opts.some((o) => o.value === prev)) sel.value = prev;
    }

    function updateCascades() {
      const p = el('paperSel').value;
      const themes = p ? (taxonomy[p] || []) : Object.values(taxonomy).flat().sort((a, b) => b.count - a.count);
      fillSelect(el('themeSel'), 'All Themes (' + themes.length + ')', themes.map((t) => ({ value: t.theme, label: t.theme + ' (' + t.count + ')' })));

      const th = el('themeSel').value;
      const subs = th
        ? ((themes.find((t) => t.theme === th) || {}).subThemes || [])
        : themes.flatMap((t) => t.subThemes).sort((a, b) => b.count - a.count).slice(0, 120);
      fillSelect(el('subSel'), 'All Sub-themes (' + subs.length + ')', subs.map((s) => ({ value: s.subTheme, label: s.subTheme + ' (' + s.count + ')' })));

      const sb = el('subSel').value;
      const topics = sb ? ((subs.find((s) => s.subTheme === sb) || {}).topics || []) : [];
      el('topicSel').disabled = topics.length === 0;
      fillSelect(
        el('topicSel'),
        topics.length ? ('All Topics (' + topics.length + ')') : 'Pick Sub-theme for Topics',
        topics.map((tp) => ({ value: tp.topic, label: tp.topic + ' (' + tp.count + ')' }))
      );
    }

    function applyFilters() {
      const q = el('qInput').value.trim().toLowerCase();
      const p = el('paperSel').value;
      const th = el('themeSel').value.toLowerCase();
      const sb = el('subSel').value.toLowerCase();
      const tp = el('topicSel').value.toLowerCase();
      const tk = el('thinkerSel').value.toLowerCase();
      const fi = el('fileSel').value === '' ? -1 : Number(el('fileSel').value);

      filtered = items.filter((it) => {
        if (fi >= 0 && it.fileIdx !== fi) return false;
        if (p && it.paper !== p) return false;
        if (th && it.theme.toLowerCase() !== th) return false;
        if (sb && it.subTheme.toLowerCase() !== sb) return false;
        if (tp && it.subTopic.toLowerCase() !== tp && !it.searchLower.includes(tp)) return false;
        if (tk && !it.thinkers.some((x) => x.toLowerCase() === tk) && !it.searchLower.includes(tk)) return false;
        if (q && !it.searchLower.includes(q)) return false;
        return true;
      });
      page = 1;
      render();
    }

    function render() {
      const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      if (page > totalPages) page = totalPages;
      const slice = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
      el('countText').textContent = filtered.length.toLocaleString() + ' questions · Page ' + page + ' of ' + totalPages;
      el('crumbText').textContent = [el('paperSel').value, el('themeSel').value, el('subSel').value, el('topicSel').value, el('thinkerSel').value].filter(Boolean).join(' › ');
      el('list').innerHTML = slice.map((it) =>
        '<article class="card"><div class="card-body">' +
        '<div class="path">' + esc([it.paper, it.theme, it.subTheme !== it.theme ? it.subTheme : '', it.fileName + ' p.' + it.page].filter(Boolean).join(' · ')) + '</div>' +
        '<h2 class="q">' + esc(it.question) + '</h2>' +
        (it.subTopic ? '<p class="topic">Topic: ' + esc(it.subTopic) + '</p>' : '') +
        (it.excerpt ? '<p class="exc">' + esc(it.excerpt.slice(0, 320)) + '</p>' : '') +
        (it.thinkers.length ? '<p class="thinkers">Thinkers: ' + esc(it.thinkers.join(', ')) + '</p>' : '') +
        '</div>' +
        (it.url ? '<a class="btn-primary" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer">Open p.' + it.page + '</a>' : '') +
        '</article>'
      ).join('') || '<div class="status">No questions matched these filters. Try clearing a sub-theme or keyword.</div>';
      el('pager').hidden = totalPages <= 1;
      el('pageText').textContent = 'Page ' + page + ' of ' + totalPages;
      el('prevBtn').disabled = page <= 1;
      el('nextBtn').disabled = page >= totalPages;
    }

    let timer;
    el('qInput').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(applyFilters, 180); });
    el('paperSel').addEventListener('change', () => { el('themeSel').value = ''; el('subSel').value = ''; el('topicSel').value = ''; updateCascades(); applyFilters(); });
    el('themeSel').addEventListener('change', () => { el('subSel').value = ''; el('topicSel').value = ''; updateCascades(); applyFilters(); });
    el('subSel').addEventListener('change', () => { el('topicSel').value = ''; updateCascades(); applyFilters(); });
    el('topicSel').addEventListener('change', applyFilters);
    el('thinkerSel').addEventListener('change', applyFilters);
    el('fileSel').addEventListener('change', applyFilters);
    el('clearBtn').addEventListener('click', () => {
      el('qInput').value = ''; el('paperSel').value = ''; el('themeSel').value = ''; el('subSel').value = '';
      el('topicSel').value = ''; el('thinkerSel').value = ''; el('fileSel').value = '';
      updateCascades(); applyFilters();
    });
    el('prevBtn').addEventListener('click', () => { page = Math.max(1, page - 1); render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    el('nextBtn').addEventListener('click', () => { page++; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });

    fetch('./data/sociology-excel-data.json')
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then((raw) => {
        const files = (raw.files || []).map((f, i) => ({
          idx: i, name: String(f[0] || ('Booklet ' + (i + 1))),
          url: f[1] ? ('https://drive.google.com/file/d/' + encodeURIComponent(String(f[1])) + '/view') : ''
        }));
        const paperC = new Map(), thinkerC = new Map(), tax = new Map();
        items = (raw.questions || []).map((r) => {
          const fObj = files[r[0]] || { name: 'Sociology Booklet', url: '' };
          const h = parseHierarchy(r[6] || '');
          const thinkers = extractThinkers(r[4] || '');
          paperC.set(h.paper, (paperC.get(h.paper) || 0) + 1);
          thinkers.forEach((tk) => thinkerC.set(tk, (thinkerC.get(tk) || 0) + 1));
          if (!tax.has(h.paper)) tax.set(h.paper, new Map());
          const pm = tax.get(h.paper);
          if (!pm.has(h.theme)) pm.set(h.theme, { count: 0, subs: new Map() });
          const te = pm.get(h.theme); te.count++;
          if (!te.subs.has(h.subTheme)) te.subs.set(h.subTheme, { count: 0, topics: new Map() });
          const se = te.subs.get(h.subTheme); se.count++;
          if (h.subTopic) se.topics.set(h.subTopic, (se.topics.get(h.subTopic) || 0) + 1);
          const question = String(r[2] || '').trim(), excerpt = String(r[3] || '').trim();
          return {
            fileIdx: r[0], fileName: fObj.name, url: fObj.url, page: Number(r[1]) || 1,
            question, excerpt, thinkers, ...h,
            searchLower: (question + ' ' + excerpt + ' ' + (r[6] || '') + ' ' + (r[4] || '') + ' ' + fObj.name).toLowerCase()
          };
        });
        for (const [p, pm] of tax) {
          taxonomy[p] = [...pm.entries()].map(([theme, tv]) => ({
            theme, count: tv.count,
            subThemes: [...tv.subs.entries()].map(([subTheme, sv]) => ({
              subTheme, count: sv.count,
              topics: [...sv.topics.entries()].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count).slice(0, 24)
            })).sort((a, b) => b.count - a.count)
          })).sort((a, b) => b.count - a.count);
        }
        fillSelect(el('paperSel'), 'All Papers', [...paperC.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => ({ value: k, label: k + ' (' + v.toLocaleString() + ')' })));
        fillSelect(el('thinkerSel'), 'All Thinkers', [...thinkerC.entries()].filter((e) => e[1] >= 2).sort((a, b) => b[1] - a[1]).slice(0, 120).map(([k, v]) => ({ value: k, label: k + ' (' + v + ')' })));
        fillSelect(el('fileSel'), 'All Booklets (' + files.length + ')', files.map((f) => ({ value: String(f.idx), label: f.name })));
        el('subtitle').textContent = items.length.toLocaleString() + ' indexed questions across ' + files.length + ' Drive booklets. Search directly or drill down by Paper, Theme, Sub-theme, Topic, or Thinker.';
        el('statusBox').hidden = true;
        el('filters').hidden = false;
        el('metaRow').hidden = false;
        updateCascades();
        applyFilters();
      })
      .catch((err) => {
        el('statusBox').textContent = 'Failed to load Sociology dataset: ' + err.message + '. Make sure ./data/sociology-excel-data.json is uploaded alongside sociology.html.';
      });
  })();
  </script>
</body>
</html>
`;
}

export function buildStaticOptionalsHtml(): string {
  return `<!doctype html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Optional Subjects Archive — CivilsAtlas</title>
  <meta name="description" content="Search 19,285 optional questions across 1,644 topper booklets by Subject, Paper/Theme, Sub-theme, Topic, and Year.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=IBM+Plex+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-canvas: #f5f3ee; --bg-surface: #fdfcfa; --bg-subtle: #ebe7de;
      --text-primary: #181b21; --text-secondary: #4a5160; --text-muted: #687080;
      --border: #dfd9cc; --border-strong: #c7bfae; --accent: #1c3f87; --accent-fg: #fff;
      --warn: #a1520a;
      --font-sans: "Plus Jakarta Sans", system-ui, sans-serif;
      --font-display: "Fraunces", Georgia, serif;
      --font-mono: "IBM Plex Mono", ui-monospace, monospace;
    }
    html[data-theme="dark"] {
      --bg-canvas: #0e1116; --bg-surface: #151922; --bg-subtle: #1e2430;
      --text-primary: #edf0f5; --text-secondary: #c0c7d4; --text-muted: #8b95a7;
      --border: #28303d; --border-strong: #394456; --accent: #6ea2ff; --accent-fg: #0b1220;
      --warn: #e09c5a;
    }
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; font-family: var(--font-sans); background: var(--bg-canvas); color: var(--text-primary); line-height: 1.5; }
    header { position: sticky; top: 0; z-index: 30; background: var(--bg-surface); border-bottom: 1px solid var(--border); }
    .hdr { max-width: 1280px; margin: 0 auto; padding: 0.75rem 1.25rem; display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
    .brand { font-family: var(--font-display); font-size: 1.25rem; font-weight: 600; color: var(--text-primary); text-decoration: none; }
    nav { display: flex; gap: 1rem; overflow-x: auto; font-size: 0.85rem; }
    nav a { color: var(--text-secondary); text-decoration: none; white-space: nowrap; font-weight: 500; }
    nav a:hover, nav a.active { color: var(--accent); }
    main { max-width: 1280px; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; }
    .top { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 1rem; margin-bottom: 1.15rem; }
    h1 { font-family: var(--font-display); font-size: 1.75rem; margin: 0; }
    .sub { color: var(--text-secondary); font-size: 0.9rem; margin: 0.25rem 0 0; }
    .tabs { display: inline-flex; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 8px; padding: 0.2rem; gap: 0.2rem; }
    .tabs button { border: 0; background: transparent; padding: 0.42rem 0.8rem; border-radius: 6px; font-weight: 600; font-size: 0.8rem; color: var(--text-secondary); cursor: pointer; }
    .tabs button.active { background: var(--accent); color: var(--accent-fg); }
    .panel { background: var(--bg-surface); border: 1px solid var(--border); border-radius: 10px; padding: 0.9rem; display: grid; gap: 0.65rem; }
    .row4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.6rem; }
    .row2 { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.6rem; }
    input, select, button { font-family: inherit; font-size: 0.84rem; border-radius: 6px; border: 1px solid var(--border); background: var(--bg-canvas); color: var(--text-primary); padding: 0.52rem 0.7rem; }
    input[type="search"] { width: 100%; }
    button { cursor: pointer; }
    .btn-primary { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); font-weight: 600; text-decoration: none; padding: 0.48rem 0.85rem; border-radius: 6px; font-size: 0.8rem; white-space: nowrap; display: inline-block; }
    .meta { margin: 1rem 0 0.75rem; font-family: var(--font-mono); font-size: 0.78rem; color: var(--text-muted); display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem; }
    .list { display: grid; gap: 0.75rem; }
    .card { background: var(--bg-surface); border: 1px solid var(--border); border-radius: 10px; padding: 1rem 1.15rem; }
    .card-top { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 1rem; align-items: flex-start; }
    .card-body { flex: 1 1 320px; min-width: 0; }
    .path { font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-muted); }
    .q { margin: 0.35rem 0 0; font-size: 0.96rem; font-weight: 600; line-height: 1.4; }
    .topic { margin: 0.3rem 0 0; font-size: 0.78rem; font-weight: 600; color: var(--accent); }
    .warn { margin: 0.3rem 0 0; font-size: 0.76rem; color: var(--warn); }
    details { margin-top: 0.65rem; border-top: 1px solid var(--border); padding-top: 0.5rem; }
    summary { cursor: pointer; font-size: 0.8rem; font-weight: 600; color: var(--accent); }
    .qlist { list-style: none; padding: 0; margin: 0.5rem 0 0; display: grid; gap: 0.45rem; font-size: 0.82rem; }
    .qlist li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--border); padding-bottom: 0.4rem; }
    .qlist li:last-child { border-bottom: 0; }
    .qlist a { font-family: var(--font-mono); color: var(--accent); text-decoration: none; white-space: nowrap; font-weight: 500; }
    .pager { display: flex; justify-content: center; align-items: center; gap: 0.8rem; margin-top: 1.25rem; font-family: var(--font-mono); font-size: 0.8rem; }
    .status { background: var(--bg-surface); border: 1px solid var(--border); border-radius: 10px; padding: 1.5rem; color: var(--text-secondary); font-size: 0.9rem; }
    @media (max-width: 900px) { .row4 { grid-template-columns: 1fr 1fr; } }
    @media (max-width: 560px) { .row4 { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <header>
    <div class="hdr">
      <a class="brand" href="./index.html">CivilsAtlas</a>
      <nav>
        <a href="./index.html">Home</a>
        <a href="./toppers.html">Toppers</a>
        <a href="./gs.html">GS Bank</a>
        <a href="./essay.html">Essay</a>
        <a class="active" href="./optionals.html">Optionals</a>
        <a href="./sociology.html">Sociology</a>
        <a href="./prelims/index.html">Prelims</a>
      </nav>
      <button id="themeBtn" type="button" aria-label="Toggle theme">Theme</button>
    </div>
  </header>
  <main>
    <div class="top">
      <div>
        <h1>Optional Subjects Archive</h1>
        <p class="sub" id="subtitle">Loading 1,644 booklets and 19,285 extracted questions…</p>
      </div>
      <div class="tabs" role="tablist">
        <button id="tabQ" type="button" class="active">By Question</button>
        <button id="tabB" type="button">By Booklet</button>
      </div>
    </div>

    <section class="panel" id="filters" hidden>
      <input id="qInput" type="search" placeholder="Search question text, topic, topper, institute, or AIR…">
      <div class="row4">
        <select id="subjSel" aria-label="Subject"><option value="">All Subjects</option></select>
        <select id="paperSel" aria-label="Paper or Theme" disabled><option value="">Pick Subject for Themes</option></select>
        <select id="subSel" aria-label="Sub-theme" disabled><option value="">Pick Subject for Sub-themes</option></select>
        <select id="topicSel" aria-label="Topic" disabled><option value="">Pick Sub-theme for Topics</option></select>
      </div>
      <div class="row2">
        <select id="yearSel" aria-label="Year"><option value="">All Years</option></select>
        <button id="clearBtn" type="button">Clear Filters</button>
      </div>
    </section>

    <div class="meta" id="metaRow" hidden>
      <span id="countText"></span>
      <span id="crumbText"></span>
    </div>
    <div id="statusBox" class="status">Loading ./data/topperscopy-optionals.json &amp; syllabus map…</div>
    <div id="list" class="list"></div>
    <div id="pager" class="pager" hidden>
      <button id="prevBtn" type="button">Prev</button>
      <span id="pageText"></span>
      <button id="nextBtn" type="button">Next</button>
    </div>
  </main>

  <script>
  (function () {
    const THEME_KEY = 'mainsprep-theme';
    function applyTheme(t) { document.documentElement.setAttribute('data-theme', t); }
    try { applyTheme(localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'); } catch {}
    document.getElementById('themeBtn').onclick = () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch {}
    };

    const el = (id) => document.getElementById(id);
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const isDriveUrl = (u) => /drive\\.google\\.com/i.test(String(u || ''));
    const isLegacyCdn = (u) => /^https?:\\/\\/cdn\\.visionias\\.in\\/toppersanswerbooklet\\//i.test(String(u || ''));
    const pageHref = (u, p) => (isDriveUrl(u) || !p || p <= 1) ? u : (u + '#page=' + p);

    let mode = 'questions', page = 1, booklets = [], questions = [], taxonomy = {}, filtered = [];

    function splitTitle(t) {
      const parts = String(t || '').trim().split(/\\s*[—–]\\s*/);
      const subTheme = parts[0].trim() || 'General';
      const tail = parts.slice(1).join(' — ').trim();
      const topics = tail ? tail.split(/\\s*[,;]\\s*/).map((s) => s.trim()).filter((s) => s.length >= 3 && s.length <= 72).slice(0, 14) : [];
      return { subTheme, topics };
    }

    function fillSelect(sel, defaultLabel, opts) {
      const prev = sel.value;
      sel.innerHTML = '<option value="">' + esc(defaultLabel) + '</option>' +
        opts.map((o) => '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>').join('');
      if (opts.some((o) => o.value === prev)) sel.value = prev;
    }

    function updateCascades() {
      const subj = el('subjSel').value;
      const nodes = subj ? (taxonomy[subj] || []) : [];
      el('paperSel').disabled = !nodes.length;
      const paperC = new Map();
      nodes.forEach((n) => paperC.set(n.paper, (paperC.get(n.paper) || 0) + n.count));
      fillSelect(el('paperSel'), subj ? (nodes.length ? 'All Papers / Themes' : 'No syllabus map') : 'Pick Subject for Themes',
        [...paperC.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => ({ value: k, label: k + ' (' + v.toLocaleString() + ')' })));

      const p = el('paperSel').value;
      const subs = nodes.filter((n) => !p || n.paper === p);
      el('subSel').disabled = !subs.length;
      fillSelect(el('subSel'), subj ? (subs.length ? ('All Sub-themes (' + subs.length + ')') : 'No sub-themes mapped') : 'Pick Subject for Sub-themes',
        subs.map((n) => ({ value: n.subTheme, label: n.subTheme + ' (' + n.count + ')' })));

      const sb = el('subSel').value;
      const topics = sb ? ((subs.find((n) => n.subTheme === sb) || {}).topics || []) : [];
      el('topicSel').disabled = !topics.length;
      fillSelect(el('topicSel'), topics.length ? ('All Topics (' + topics.length + ')') : 'Pick Sub-theme for Topics',
        topics.map((tp) => ({ value: tp, label: tp })));
    }

    function applyFilters() {
      const q = el('qInput').value.trim().toLowerCase();
      const subj = el('subjSel').value;
      const p = el('paperSel').value;
      const sb = el('subSel').value;
      const tp = el('topicSel').value.toLowerCase();
      const yr = Number(el('yearSel').value) || 0;

      if (mode === 'questions') {
        filtered = questions.filter((it) => {
          if (subj && it.subject !== subj) return false;
          if (p && it.paper !== p) return false;
          if (sb && it.subTheme !== sb) return false;
          if (tp && !it.searchLower.includes(tp) && it.topic.toLowerCase() !== tp) return false;
          if (yr && it.year !== yr) return false;
          if (q && !it.searchLower.includes(q)) return false;
          return true;
        });
      } else {
        filtered = booklets.filter((it) => {
          if (subj && it.subject !== subj) return false;
          if (p && !it.themes.includes(p)) return false;
          if (sb && !it.subThemes.includes(sb)) return false;
          if (tp && !it.searchLower.includes(tp)) return false;
          if (yr && it.year !== yr) return false;
          if (q && !it.searchLower.includes(q)) return false;
          return true;
        });
      }
      page = 1;
      render();
    }

    function render() {
      const perPage = mode === 'questions' ? 30 : 20;
      const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
      if (page > totalPages) page = totalPages;
      const slice = filtered.slice((page - 1) * perPage, page * perPage);
      el('countText').textContent = filtered.length.toLocaleString() + ' ' + mode + ' · Page ' + page + ' of ' + totalPages;
      el('crumbText').textContent = [el('subjSel').value, el('paperSel').value, el('subSel').value, el('topicSel').value].filter(Boolean).join(' › ');

      if (!slice.length) {
        el('list').innerHTML = '<div class="status">No ' + mode + ' matched these filters. Try widening the topic or clearing search terms.</div>';
      } else if (mode === 'questions') {
        el('list').innerHTML = slice.map((it) =>
          '<article class="card"><div class="card-top"><div class="card-body">' +
          '<div class="path">' + esc([it.subject, it.paper !== 'General' ? it.paper : '', it.subTheme !== 'Uncategorized' ? it.subTheme : '', it.air ? ('AIR ' + it.air) : '', it.year || '', it.topper + ' · p.' + it.page].filter(Boolean).join(' · ')) + '</div>' +
          '<h2 class="q">' + esc(it.text) + '</h2>' +
          (it.topic ? '<p class="topic">Topic: ' + esc(it.topic) + '</p>' : '') +
          (it.legacy ? '<p class="warn">Unavailable on VisionIAS (HTTP 403)</p>' : '') +
          '</div>' +
          (it.url ? '<a class="btn-primary" href="' + esc(pageHref(it.url, it.page)) + '" target="_blank" rel="noopener noreferrer">Open p.' + it.page + '</a>' : '') +
          '</div></article>'
        ).join('');
      } else {
        el('list').innerHTML = slice.map((it) =>
          '<article class="card"><div class="card-top"><div class="card-body">' +
          '<div class="path">' + esc([it.subject, it.air ? ('AIR ' + it.air) : '', it.year || '', it.source || ''].filter(Boolean).join(' · ')) + '</div>' +
          '<h2 class="q">' + esc(it.topper) + '</h2>' +
          (it.note ? '<p class="path" style="margin-top:0.25rem">' + esc(it.note) + '</p>' : '') +
          (it.subThemes.length ? '<p class="path" style="margin-top:0.25rem">Themes: ' + esc(it.subThemes.slice(0, 4).join(' · ')) + '</p>' : '') +
          '</div>' +
          (it.url ? '<a class="btn-primary" href="' + esc(pageHref(it.url, it.questions[0] ? it.questions[0].page : 1)) + '" target="_blank" rel="noopener noreferrer">Open Booklet</a>' : '') +
          '</div>' +
          (it.questions.length ? '<details><summary>Show ' + it.questions.length + ' indexed questions</summary><ul class="qlist">' +
            it.questions.map((qi) => '<li><span>' + esc(qi.text) + '</span>' + (it.url ? '<a href="' + esc(pageHref(it.url, qi.page)) + '" target="_blank" rel="noopener noreferrer">p.' + qi.page + '</a>' : '') + '</li>').join('') +
            '</ul></details>' : '') +
          '</article>'
        ).join('');
      }
      el('pager').hidden = totalPages <= 1;
      el('pageText').textContent = 'Page ' + page + ' of ' + totalPages;
      el('prevBtn').disabled = page <= 1;
      el('nextBtn').disabled = page >= totalPages;
    }

    el('tabQ').onclick = () => { mode = 'questions'; el('tabQ').classList.add('active'); el('tabB').classList.remove('active'); applyFilters(); };
    el('tabB').onclick = () => { mode = 'booklets'; el('tabB').classList.add('active'); el('tabQ').classList.remove('active'); applyFilters(); };
    let timer;
    el('qInput').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(applyFilters, 180); });
    el('subjSel').addEventListener('change', () => { el('paperSel').value = ''; el('subSel').value = ''; el('topicSel').value = ''; updateCascades(); applyFilters(); });
    el('paperSel').addEventListener('change', () => { el('subSel').value = ''; el('topicSel').value = ''; updateCascades(); applyFilters(); });
    el('subSel').addEventListener('change', () => { el('topicSel').value = ''; updateCascades(); applyFilters(); });
    el('topicSel').addEventListener('change', applyFilters);
    el('yearSel').addEventListener('change', applyFilters);
    el('clearBtn').addEventListener('click', () => {
      el('qInput').value = ''; el('subjSel').value = ''; el('paperSel').value = ''; el('subSel').value = ''; el('topicSel').value = ''; el('yearSel').value = '';
      updateCascades(); applyFilters();
    });
    el('prevBtn').addEventListener('click', () => { page = Math.max(1, page - 1); render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    el('nextBtn').addEventListener('click', () => { page++; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });

    Promise.all([
      fetch('./data/topperscopy-optionals.json').then((r) => { if (!r.ok) throw new Error('optionals HTTP ' + r.status); return r.json(); }),
      fetch('./data/topperscopy-syllabus-optionals.json').then((r) => r.ok ? r.json() : {}).catch(() => ({}))
    ]).then(([raw, syl]) => {
      const sylBySubj = new Map();
      for (const [subj, obj] of Object.entries((syl && syl.papers) || {})) {
        const nodes = (obj.nodes || []).map((n) => {
          const sp = splitTitle(n.t);
          return { id: n.id, paper: String(n.g || 'General'), subTheme: sp.subTheme, topics: sp.topics, kw: (n.kw || []).map((k) => String(k).toLowerCase()).filter((k) => k.length >= 3), count: 0 };
        });
        if (nodes.length) sylBySubj.set(subj, nodes);
      }
      const subjC = new Map(), years = new Set();
      booklets = (raw.entries || []).map((e) => {
        const subject = e.s || 'Other', year = Number(e.y) || 0, url = e.u || '';
        subjC.set(subject, (subjC.get(subject) || 0) + 1);
        if (year) years.add(year);
        const qs = (e.q || []).map((q) => ({ page: Number(q[0]) || 1, text: String(q[1] || '') })).filter((q) => q.text);
        const matchers = sylBySubj.get(subject) || [];
        const bThemes = new Set(), bSubs = new Set();
        const legacy = isLegacyCdn(url);
        qs.forEach((qi) => {
          const ql = qi.text.toLowerCase();
          let best = null, bestScore = 0, firstKw = '';
          for (const nd of matchers) {
            let sc = 0, fk = '';
            for (const kw of nd.kw) {
              if (ql.includes(kw)) { sc += kw.length >= 8 ? 3 : kw.length >= 5 ? 2 : 1; if (!fk || kw.length > fk.length) fk = kw; }
            }
            if (sc > bestScore) { bestScore = sc; best = nd; firstKw = fk; }
          }
          const paper = best ? best.paper : 'General';
          const subTheme = best ? best.subTheme : 'Uncategorized';
          let topic = '';
          if (best) {
            best.count++; bThemes.add(paper); bSubs.add(subTheme);
            const hit = best.topics.find((tp) => { const tl = tp.toLowerCase(); return ql.includes(tl) || (firstKw && tl.includes(firstKw)); });
            topic = hit || (firstKw ? firstKw.charAt(0).toUpperCase() + firstKw.slice(1) : best.subTheme);
          }
          questions.push({
            topper: e.t || 'Unknown', subject, url, air: Number(e.a) || 0, year, source: e.src || '',
            page: qi.page, text: qi.text, paper, subTheme, topic, legacy,
            searchLower: (qi.text + ' ' + (e.t || '') + ' ' + subject + ' ' + paper + ' ' + subTheme + ' ' + topic + ' ' + (e.src || '') + ' ' + year).toLowerCase()
          });
        });
        return {
          topper: e.t || 'Unknown', subject, url, air: Number(e.a) || 0, year, source: e.src || '', note: e.n || '',
          questions: qs, themes: [...bThemes], subThemes: [...bSubs],
          searchLower: ((e.t || '') + ' ' + subject + ' ' + (e.src || '') + ' ' + (e.n || '') + ' ' + year + ' ' + [...bSubs].join(' ') + ' ' + qs.map((x) => x.text).join(' ')).toLowerCase()
        };
      });
      booklets.sort((a, b) => (b.year - a.year) || ((a.air || 9999) - (b.air || 9999)));
      questions.sort((a, b) => (b.year - a.year) || ((a.air || 9999) - (b.air || 9999)));
      for (const [subj, nodes] of sylBySubj) {
        taxonomy[subj] = nodes.map((n) => ({ id: n.id, paper: n.paper, subTheme: n.subTheme, topics: n.topics, count: n.count }))
          .sort((a, b) => a.paper.localeCompare(b.paper) || b.count - a.count);
      }
      fillSelect(el('subjSel'), 'All Subjects (' + subjC.size + ')', [...subjC.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ value: k, label: k + ' (' + v + ')' })));
      fillSelect(el('yearSel'), 'All Years', [...years].sort((a, b) => b - a).map((y) => ({ value: String(y), label: String(y) })));
      el('tabQ').textContent = 'By Question (' + questions.length.toLocaleString() + ')';
      el('tabB').textContent = 'By Booklet (' + booklets.length.toLocaleString() + ')';
      el('subtitle').textContent = questions.length.toLocaleString() + ' extracted questions across ' + booklets.length.toLocaleString() + ' topper booklets (' + subjC.size + ' subjects).';
      el('statusBox').hidden = true;
      el('filters').hidden = false;
      el('metaRow').hidden = false;
      updateCascades();
      applyFilters();
    }).catch((err) => {
      el('statusBox').textContent = 'Failed to load Optionals data: ' + err.message + '. Upload ./data/topperscopy-optionals.json and ./data/topperscopy-syllabus-optionals.json.';
    });
  })();
  </script>
</body>
</html>
`;
}

export function buildGithubPagesReadmeMd(): string {
  return `# CivilsAtlas — GitHub Pages Deployment

This folder is the **exact same CivilsAtlas React application** compiled into a 100% static, zero-server bundle ready for **GitHub Pages** (identical landing page, images, hamburger menu, Mock & Brainstorm Studio, Toppers Archive, GS Bank, Essay Sheet, Optionals & Sociology with Theme / Sub-theme / Topic filters, Prelims PYQs, and Google Sheets progress sync).

## Publish on GitHub Pages in 2 Minutes
1. Unzip this folder.
2. Upload **all files inside this folder** to the root of your GitHub repository's \`main\` branch (overwrite older files if updating an existing repo).
   - Keep \`.nojekyll\`, \`assets/\`, \`data/\`, and \`prelims/\` intact.
3. In your GitHub repo, open **Settings → Pages**:
   - **Source:** Deploy from a branch
   - **Branch:** \`main\` · **Folder:** \`/ (root)\`
   - Click **Save**.

Your site goes live at \`https://<username>.github.io/<repo-name>/\` in ~1 minute.

## Deep Links & Older Bookmarks
- Hash links jump directly to any module:
  - \`#studio\` (Mock & Brainstorm Studio)
  - \`#toppers\` (Toppers Answer Archive)
  - \`#gs\` (GS Bank & PYQs)
  - \`#essay\` (Essay Topper Sheet)
  - \`#optionals\` (Optional Subjects — By Question / By Booklet + Theme/Sub-theme/Topic filters)
  - \`#sociology\` (Sociology Optional — Paper/Theme/Sub-theme/Topic/Thinker filters)
  - \`#prelims\` (Prelims PYQ Practice)
- Legacy URLs (\`toppers.html\`, \`gs.html\`, \`essay.html\`, \`optionals.html\`, \`sociology.html\`, including \`gs.html#sociology\`) automatically redirect straight into the matching CivilsAtlas page.

## Google Sheets Progress Sync (\`Code.gs\`)
1. Open a new Google Sheet → **Extensions → Apps Script**.
2. Paste the included \`Code.gs\` file and save.
3. *(Recommended)* **Project Settings → Script Properties** → add \`SYNC_TOKEN\` with your private passphrase.
4. **Deploy → New deployment → Web app** (*Execute as: Me*, *Who has access: Anyone*).
5. Open **Menu (☰) → Save & Sync Progress** in CivilsAtlas, paste your \`/exec\` URL and token, click **Test**, then **Push Progress**.
`;
}
