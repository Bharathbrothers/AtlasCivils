import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Loader2, Plus, RotateCcw, Search } from 'lucide-react';
import type { PracticeQuestion, PreviewTarget, SociologyMeta, SociologyQuestionItem } from '../types';
import { makeQuestionProgressKey } from '../utils/progressMeta';

interface SociologyViewProps {
  ready: boolean;
  onOpenPdf: (target: PreviewTarget) => void;
  selectedIds: Set<string>;
  onToggleSelect: (q: PracticeQuestion) => void;
}

export function SociologyView({ ready, onOpenPdf, selectedIds, onToggleSelect }: SociologyViewProps) {
  const [meta, setMeta] = useState<SociologyMeta | null>(null);
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [paper, setPaper] = useState('');
  const [theme, setTheme] = useState('');
  const [subTheme, setSubTheme] = useState('');
  const [topic, setTopic] = useState('');
  const [thinker, setThinker] = useState('');
  const [fileIdx, setFileIdx] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<SociologyQuestionItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setQ(qInput);
      setPage(1);
    }, 200);
    return () => window.clearTimeout(id);
  }, [qInput]);

  useEffect(() => {
    if (!ready) return;
    fetch('/api/sociology/meta')
      .then((r) => (r.status === 200 ? r.json() : null))
      .then((d) => d && setMeta(d as SociologyMeta))
      .catch(() => {});
  }, [ready]);

  useEffect(() => {
    if (!ready || !meta) return;
    const ctrl = new AbortController();
    setLoading(true);
    fetch('/api/sociology/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({ q, paper, theme, subTheme, topic, thinker, fileIdx, page, limit: 30 }),
    })
      .then((r) => r.json())
      .then((d) => {
        setItems(d.items || []);
        setTotal(d.total || 0);
        setTotalPages(d.totalPages || 1);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setLoading(false);
      });
    return () => ctrl.abort();
  }, [ready, meta, q, paper, theme, subTheme, topic, thinker, fileIdx, page]);

  // Cascading filter options: Paper -> Theme -> Sub-theme -> Topic
  const availableThemes = useMemo(() => {
    if (!meta) return [];
    if (paper) return meta.taxonomy[paper] || [];
    const merged: Array<{ theme: string; count: number; subThemes: (typeof meta.taxonomy)[string][number]['subThemes'] }> = [];
    for (const pThemes of Object.values(meta.taxonomy || {})) {
      for (const t of pThemes) merged.push(t);
    }
    return merged.sort((a, b) => b.count - a.count);
  }, [meta, paper]);

  const availableSubThemes = useMemo(() => {
    if (!theme) {
      return availableThemes.flatMap((t) => t.subThemes).sort((a, b) => b.count - a.count).slice(0, 120);
    }
    const found = availableThemes.find((t) => t.theme === theme);
    return found ? found.subThemes : [];
  }, [availableThemes, theme]);

  const availableTopics = useMemo(() => {
    if (!subTheme) return [];
    const found = availableSubThemes.find((s) => s.subTheme === subTheme);
    return found ? found.topics : [];
  }, [availableSubThemes, subTheme]);

  const hasActiveFilters = Boolean(q || paper || theme || subTheme || topic || thinker || fileIdx);

  const resetFilters = () => {
    setQInput('');
    setQ('');
    setPaper('');
    setTheme('');
    setSubTheme('');
    setTopic('');
    setThinker('');
    setFileIdx('');
    setPage(1);
  };

  if (!ready || !meta) {
    return (
      <div
        className="flex items-center gap-3 rounded-xl border p-8 text-sm"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
      >
        <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} aria-hidden="true" />
        Loading Sociology Optional index (5,531 questions across 415 PDFs)…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
        <h2 className="font-display text-2xl font-semibold">Sociology Optional Index</h2>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
          {meta.totalQuestions.toLocaleString()} indexed questions across {meta.totalFiles} booklets. Search directly or drill down by Paper, Theme, Sub-theme, Topic, or Thinker to study one topic across all toppers.
        </p>
      </div>

      {/* Search & Cascading Taxonomy Filters */}
      <div
        className="space-y-3 rounded-lg border p-3.5 sm:p-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
          <input
            type="search"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            placeholder="Search any question, thinker, concept, or excerpt (e.g. anomie, Sanskritisation, caste, Marx)…"
            className="w-full rounded-md border py-2.5 pr-3 pl-9 text-sm"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={paper}
            onChange={(e) => {
              setPaper(e.target.value);
              setTheme('');
              setSubTheme('');
              setTopic('');
              setPage(1);
            }}
            aria-label="Filter by Paper"
            className="rounded-md border px-3 py-2 text-xs font-medium"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <option value="">All Papers</option>
            {(meta.papers || []).map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} ({p.count.toLocaleString()})
              </option>
            ))}
          </select>

          <select
            value={theme}
            onChange={(e) => {
              setTheme(e.target.value);
              setSubTheme('');
              setTopic('');
              setPage(1);
            }}
            aria-label="Filter by Theme"
            className="rounded-md border px-3 py-2 text-xs font-medium"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <option value="">All Themes ({availableThemes.length})</option>
            {availableThemes.map((t, i) => (
              <option key={`${t.theme}-${i}`} value={t.theme}>
                {t.theme} ({t.count})
              </option>
            ))}
          </select>

          <select
            value={subTheme}
            onChange={(e) => {
              setSubTheme(e.target.value);
              setTopic('');
              setPage(1);
            }}
            aria-label="Filter by Sub-theme"
            className="rounded-md border px-3 py-2 text-xs font-medium"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <option value="">All Sub-themes ({availableSubThemes.length})</option>
            {availableSubThemes.map((s, i) => (
              <option key={`${s.subTheme}-${i}`} value={s.subTheme}>
                {s.subTheme} ({s.count})
              </option>
            ))}
          </select>

          <select
            value={topic}
            disabled={availableTopics.length === 0}
            onChange={(e) => {
              setTopic(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Specific Topic"
            className="rounded-md border px-3 py-2 text-xs font-medium disabled:opacity-50"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <option value="">
              {availableTopics.length ? `All Topics (${availableTopics.length})` : 'Pick a Sub-theme for Topics'}
            </option>
            {availableTopics.map((tp, i) => (
              <option key={`${tp.topic}-${i}`} value={tp.topic}>
                {tp.topic} ({tp.count})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <select
            value={thinker}
            onChange={(e) => {
              setThinker(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Thinker"
            className="rounded-md border px-3 py-2 text-xs"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <option value="">All Thinkers ({(meta.thinkers || []).length})</option>
            {(meta.thinkers || []).map((th) => (
              <option key={th.name} value={th.name}>
                {th.name} ({th.count})
              </option>
            ))}
          </select>

          <select
            value={fileIdx}
            onChange={(e) => {
              setFileIdx(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Booklet"
            className="rounded-md border px-3 py-2 text-xs"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <option value="">All Booklets ({meta.files.length})</option>
            {meta.files.map((f) => (
              <option key={f.idx} value={String(f.idx)}>
                {f.name}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-md border px-3 py-2 text-xs font-medium whitespace-nowrap"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {/* Results meta & active path */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div className="font-mono-num flex items-center gap-2">
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--accent)' }} aria-hidden="true" />}
          {total.toLocaleString()} questions · Page {page} of {totalPages}
        </div>
        {(paper || theme || subTheme || topic || thinker) && (
          <div className="truncate font-medium" style={{ color: 'var(--text-secondary)' }}>
            {[paper, theme, subTheme, topic, thinker ? `Thinker: ${thinker}` : ''].filter(Boolean).join(' › ')}
          </div>
        )}
      </div>

      {items.length === 0 && !loading && (
        <div
          className="rounded-lg border p-8 text-center text-sm"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
        >
          No Sociology questions matched these filters. Try clearing a sub-theme or searching a broader keyword.
        </div>
      )}

      <div className={`space-y-3 ${loading ? 'opacity-65' : ''}`}>
        {items.map((it, idx) => {
          const qId = `soc:${it.fileIdx}:${it.page}:${it.question.slice(0, 30)}`;
          const isSel = selectedIds.has(qId);
          return (
            <article
              key={`${it.fileIdx}-${it.page}-${idx}`}
              className="flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4 sm:p-5"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: isSel ? 'var(--accent)' : 'var(--border-hairline)' }}
            >
              <div className="min-w-0 flex-1 basis-72">
                <div className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {[it.paper, it.theme, it.subTheme !== it.theme ? it.subTheme : '', `${it.fileName} p.${it.page}`]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
                <h3 className="mt-1.5 text-base font-semibold leading-snug">{it.question}</h3>
                {it.subTopic && (
                  <p className="mt-1 text-xs font-medium" style={{ color: 'var(--accent)' }}>
                    Topic: {it.subTopic}
                  </p>
                )}
                {it.excerpt && (
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {it.excerpt}
                  </p>
                )}
                {it.thinkers && it.thinkers.length > 0 && (
                  <p className="mt-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                    Thinkers: {it.thinkers.join(', ')}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onToggleSelect({
                      id: qId,
                      text: it.question,
                      paper: `Sociology · ${it.paper}`,
                      subject: it.theme || 'Sociology',
                      marks: 10,
                      source: it.fileName,
                      excerpt: it.excerpt || undefined,
                      url: it.url || undefined,
                      page: it.page || 1,
                      isDrive: true,
                      isLegacyVision: false,
                    })
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 py-2 text-xs font-medium whitespace-nowrap"
                  style={
                    isSel
                      ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                      : { backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
                  }
                >
                  {isSel ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  {isSel ? 'Selected' : 'Select'}
                </button>
                {it.url && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPdf({
                        key: makeQuestionProgressKey('socq', it.url, it.page, it.question),
                        title: it.question.slice(0, 140),
                        subtitle: `Sociology · ${it.paper}${it.theme ? ` · ${it.theme}` : ''} · ${it.fileName} · p.${it.page}`,
                        url: it.url,
                        page: it.page,
                        isDrive: true,
                        isLegacyVision: false,
                      })
                    }
                    className="cursor-pointer rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    Open p.{it.page}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => {
              setPage((p) => Math.max(1, p - 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-3.5 py-2 text-xs font-medium disabled:opacity-45"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Prev
          </button>
          <span className="font-mono-num text-xs" style={{ color: 'var(--text-secondary)' }}>
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => {
              setPage((p) => Math.min(totalPages, p + 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-3.5 py-2 text-xs font-medium disabled:opacity-45"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
