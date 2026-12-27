import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Loader2, Plus, RotateCcw, Search } from 'lucide-react';
import type {
  OptionalBookletItem,
  OptionalQuestionItem,
  OptionalsMeta,
  PracticeQuestion,
  PreviewTarget,
} from '../types';
import { makeQuestionProgressKey } from '../utils/progressMeta';

interface OptionalsViewProps {
  ready: boolean;
  onOpenPdf: (target: PreviewTarget) => void;
  selectedIds: Set<string>;
  onToggleSelect: (q: PracticeQuestion) => void;
}

export function OptionalsView({ ready, onOpenPdf, selectedIds, onToggleSelect }: OptionalsViewProps) {
  const [meta, setMeta] = useState<OptionalsMeta | null>(null);
  const [mode, setMode] = useState<'questions' | 'booklets'>('questions');
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [subject, setSubject] = useState('');
  const [paper, setPaper] = useState('');
  const [subTheme, setSubTheme] = useState('');
  const [topic, setTopic] = useState('');
  const [year, setYear] = useState('');
  const [page, setPage] = useState(1);
  const [booklets, setBooklets] = useState<OptionalBookletItem[]>([]);
  const [questions, setQuestions] = useState<OptionalQuestionItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const id = window.setTimeout(() => {
      setQ(qInput);
      setPage(1);
    }, 200);
    return () => window.clearTimeout(id);
  }, [qInput]);

  useEffect(() => {
    if (!ready) return;
    fetch('/api/optionals/meta')
      .then((r) => (r.status === 200 ? r.json() : null))
      .then((d) => d && setMeta(d as OptionalsMeta))
      .catch(() => {});
  }, [ready]);

  useEffect(() => {
    if (!ready || !meta) return;
    const ctrl = new AbortController();
    setLoading(true);
    fetch('/api/optionals/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        mode,
        q,
        subject,
        paper,
        subTheme,
        topic,
        year,
        page,
        limit: mode === 'questions' ? 30 : 20,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (mode === 'questions') {
          setQuestions(d.questions || []);
        } else {
          setBooklets(d.items || []);
        }
        setTotal(d.total || 0);
        setTotalPages(d.totalPages || 1);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setLoading(false);
      });
    return () => ctrl.abort();
  }, [ready, meta, mode, q, subject, paper, subTheme, topic, year, page]);

  // Cascading Subject -> Paper (Theme) -> Sub-theme -> Topic options
  const subjectNodes = useMemo(() => {
    if (!meta || !subject) return [];
    return meta.taxonomy?.[subject] || [];
  }, [meta, subject]);

  const availablePapers = useMemo(() => {
    if (!subjectNodes.length) return [];
    const map = new Map<string, number>();
    for (const n of subjectNodes) {
      map.set(n.paper, (map.get(n.paper) || 0) + n.count);
    }
    return [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name));
  }, [subjectNodes]);

  const availableSubThemes = useMemo(() => {
    if (!subjectNodes.length) return [];
    return subjectNodes.filter((n) => !paper || n.paper === paper);
  }, [subjectNodes, paper]);

  const availableTopics = useMemo(() => {
    if (!subTheme) return [];
    const node = availableSubThemes.find((n) => n.subTheme === subTheme);
    return node ? node.topics : [];
  }, [availableSubThemes, subTheme]);

  const hasActiveFilters = Boolean(q || subject || paper || subTheme || topic || year);

  const resetFilters = () => {
    setQInput('');
    setQ('');
    setSubject('');
    setPaper('');
    setSubTheme('');
    setTopic('');
    setYear('');
    setPage(1);
  };

  if (!ready || !meta) {
    return (
      <div
        className="flex items-center gap-3 rounded-xl border p-8 text-sm"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
      >
        <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} aria-hidden="true" />
        Loading Optional Subjects archive (1,644 booklets &amp; 19,285 questions)…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
        <div>
          <h2 className="font-display text-2xl font-semibold">Optional Subjects Archive</h2>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            {meta.totalQuestions.toLocaleString()} extracted questions across {meta.totalBooklets.toLocaleString()} topper copies ({meta.subjects.length} subjects). Filter by Subject, Theme/Paper, Sub-theme, and Topic.
          </p>
        </div>

        {/* Mode Toggle: Question-wise vs Booklet-wise */}
        <div
          className="inline-flex rounded-lg border p-1"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          role="tablist"
          aria-label="Browse mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'questions'}
            onClick={() => {
              setMode('questions');
              setPage(1);
            }}
            className="cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors"
            style={
              mode === 'questions'
                ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }
                : { color: 'var(--text-secondary)' }
            }
          >
            By Question ({meta.totalQuestions.toLocaleString()})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'booklets'}
            onClick={() => {
              setMode('booklets');
              setPage(1);
            }}
            className="cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors"
            style={
              mode === 'booklets'
                ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }
                : { color: 'var(--text-secondary)' }
            }
          >
            By Booklet ({meta.totalBooklets.toLocaleString()})
          </button>
        </div>
      </div>

      {/* Search & Cascading Filters */}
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
            placeholder="Search question text, topic, topper, institute, or AIR…"
            className="w-full rounded-md border py-2.5 pr-3 pl-9 text-sm"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              setPaper('');
              setSubTheme('');
              setTopic('');
              setPage(1);
            }}
            aria-label="Filter by Subject"
            className="rounded-md border px-3 py-2 text-xs font-medium"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <option value="">All Subjects ({meta.subjects.length})</option>
            {meta.subjects.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name} ({mode === 'questions' ? `${s.questionCount.toLocaleString()} Qs` : `${s.count} copies`})
              </option>
            ))}
          </select>

          <select
            value={paper}
            disabled={!subject || availablePapers.length === 0}
            onChange={(e) => {
              setPaper(e.target.value);
              setSubTheme('');
              setTopic('');
              setPage(1);
            }}
            aria-label="Filter by Paper or Theme"
            className="rounded-md border px-3 py-2 text-xs font-medium disabled:opacity-50"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <option value="">{subject ? (availablePapers.length ? 'All Papers / Themes' : 'No syllabus map') : 'Pick Subject for Themes'}</option>
            {availablePapers.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} ({p.count.toLocaleString()})
              </option>
            ))}
          </select>

          <select
            value={subTheme}
            disabled={!subject || availableSubThemes.length === 0}
            onChange={(e) => {
              setSubTheme(e.target.value);
              setTopic('');
              setPage(1);
            }}
            aria-label="Filter by Sub-theme"
            className="rounded-md border px-3 py-2 text-xs font-medium disabled:opacity-50"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <option value="">
              {subject
                ? availableSubThemes.length
                  ? `All Sub-themes (${availableSubThemes.length})`
                  : 'No sub-themes mapped'
                : 'Pick Subject for Sub-themes'}
            </option>
            {availableSubThemes.map((n) => (
              <option key={n.id} value={n.subTheme}>
                {n.subTheme} ({n.count})
              </option>
            ))}
          </select>

          <select
            value={topic}
            disabled={!subTheme || availableTopics.length === 0}
            onChange={(e) => {
              setTopic(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Topic"
            className="rounded-md border px-3 py-2 text-xs font-medium disabled:opacity-50"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <option value="">
              {availableTopics.length ? `All Topics (${availableTopics.length})` : 'Pick Sub-theme for Topics'}
            </option>
            {availableTopics.map((tp) => (
              <option key={tp} value={tp}>
                {tp}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <select
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Year"
            className="w-full rounded-md border px-3 py-2 text-xs sm:w-44"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <option value="">All Years</option>
            {meta.years.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 py-2 text-xs font-medium whitespace-nowrap"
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

      {/* Results count & breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div className="font-mono-num flex items-center gap-2">
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--accent)' }} aria-hidden="true" />}
          {total.toLocaleString()} {mode === 'questions' ? 'questions' : 'booklets'} · Page {page} of {totalPages}
        </div>
        {(subject || paper || subTheme || topic) && (
          <div className="truncate font-medium" style={{ color: 'var(--text-secondary)' }}>
            {[subject, paper, subTheme, topic].filter(Boolean).join(' › ')}
          </div>
        )}
      </div>

      {/* Empty state */}
      {!loading && ((mode === 'questions' && questions.length === 0) || (mode === 'booklets' && booklets.length === 0)) && (
        <div
          className="rounded-lg border p-8 text-center text-sm"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
        >
          No {mode === 'questions' ? 'questions' : 'booklets'} matched these filters. Try widening the topic or clearing search terms.
        </div>
      )}

      {/* Question-wise View */}
      {mode === 'questions' ? (
        <div className={`space-y-3 ${loading ? 'opacity-65' : ''}`}>
          {questions.map((it) => {
            const isSel = selectedIds.has(it.id);
            return (
              <article
                key={it.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4 sm:p-5"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: isSel ? 'var(--accent)' : 'var(--border-hairline)' }}
              >
                <div className="min-w-0 flex-1 basis-72">
                  <div className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {[
                      it.subject,
                      it.paper !== 'General' ? it.paper : '',
                      it.subTheme !== 'Uncategorized' ? it.subTheme : '',
                      it.air ? `AIR ${it.air}` : '',
                      it.year || '',
                      `${it.topper} · p.${it.page}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold leading-snug">{it.text}</h3>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
                    {it.topic && (
                      <span className="font-medium" style={{ color: 'var(--accent)' }}>
                        Topic: {it.topic}
                      </span>
                    )}
                    {it.isLegacyVision && (
                      <span style={{ color: 'var(--review)' }}>Unavailable on VisionIAS (HTTP 403)</span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onToggleSelect({
                        id: it.id,
                        text: it.text,
                        paper: it.subject,
                        subject: it.subTheme !== 'Uncategorized' ? it.subTheme : it.subject,
                        marks: 15,
                        year: it.year || undefined,
                        source: `${it.topper}${it.source ? ` (${it.source})` : ''}`,
                        url: it.url || undefined,
                        page: it.page || 1,
                        isDrive: it.isDrive,
                        isLegacyVision: it.isLegacyVision,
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
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPdf({
                        key: makeQuestionProgressKey('optq', it.url, it.page, it.text),
                        title: it.text.slice(0, 140),
                        subtitle: `${it.topper}${it.air ? ` · AIR ${it.air}` : ''}${it.year ? ` · ${it.year}` : ''} · ${it.subject}${it.paper && it.paper !== 'General' ? ` · ${it.paper}` : ''} · p.${it.page}`,
                        url: it.url,
                        page: it.page,
                        isDrive: it.isDrive,
                        isLegacyVision: it.isLegacyVision,
                      })
                    }
                    className="cursor-pointer rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    Open p.{it.page}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Booklet-wise View */
        <div className={`space-y-3 ${loading ? 'opacity-65' : ''}`}>
          {booklets.map((it, idx) => {
            const isOpen = Boolean(expanded[it.url]);
            return (
              <article
                key={`${it.url}-${idx}`}
                className="rounded-lg border p-4 sm:p-5"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 basis-72">
                    <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                      {[it.subject, it.air ? `AIR ${it.air}` : '', it.year || '', it.source || ''].filter(Boolean).join(' · ')}
                    </div>
                    <h3 className="mt-1 text-base font-semibold">{it.topper}</h3>
                    {it.note && (
                      <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {it.note}
                      </p>
                    )}
                    {it.subThemes && it.subThemes.length > 0 && (
                      <p className="mt-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                        Themes: {it.subThemes.slice(0, 4).join(' · ')}
                        {it.subThemes.length > 4 ? ` +${it.subThemes.length - 4} more` : ''}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPdf({
                        key: `opt:${it.url}`,
                        title: `${it.topper} — ${it.subject} Booklet`,
                        subtitle: it.note || it.source,
                        url: it.url,
                        page: it.questions[0]?.page || 1,
                        isDrive: it.isDrive,
                        isLegacyVision: it.isLegacyVision,
                      })
                    }
                    className="cursor-pointer rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    Open Booklet
                  </button>
                </div>

                {it.questions.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setExpanded((prev) => ({ ...prev, [it.url]: !isOpen }))}
                      className="mt-3 inline-flex cursor-pointer items-center gap-1 text-xs font-medium"
                      style={{ color: 'var(--accent)' }}
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                      {isOpen ? 'Hide' : 'Show'} {it.questions.length} indexed questions
                    </button>
                    {isOpen && (
                      <ul className="mt-2.5 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                        {it.questions.map((qItem, qi) => (
                          <li
                            key={`${qItem.page}-${qi}`}
                            className="flex flex-wrap items-start justify-between gap-2 border-b py-2.5 text-xs last:border-b-0"
                            style={{ borderColor: 'var(--border-hairline)' }}
                          >
                            <span className="min-w-0 flex-1 basis-60 leading-relaxed">{qItem.text}</span>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenPdf({
                                  key: makeQuestionProgressKey('optq', it.url, qItem.page, qItem.text),
                                  title: qItem.text.slice(0, 140),
                                  subtitle: `${it.topper}${it.air ? ` · AIR ${it.air}` : ''}${it.year ? ` · ${it.year}` : ''} · ${it.subject} · p.${qItem.page}`,
                                  url: it.url,
                                  page: qItem.page,
                                  isDrive: it.isDrive,
                                  isLegacyVision: it.isLegacyVision,
                                })
                              }
                              className="font-mono-num shrink-0 cursor-pointer font-medium hover:underline"
                              style={{ color: 'var(--accent)' }}
                            >
                              Open p.{qItem.page}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}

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
