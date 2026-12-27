import { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Loader2, Plus, Search } from 'lucide-react';
import type { GsMeta, GsPyqItem, GsQuestionItem, PracticeQuestion, PreviewTarget } from '../types';

interface GsBankViewProps {
  ready: boolean;
  onOpenPdf: (target: PreviewTarget) => void;
  selectedIds: Set<string>;
  onToggleSelect: (q: PracticeQuestion) => void;
}

export function GsBankView({ ready, onOpenPdf, selectedIds, onToggleSelect }: GsBankViewProps) {
  const [meta, setMeta] = useState<GsMeta | null>(null);
  const [tab, setTab] = useState<'questions' | 'pyqs'>('questions');
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [paper, setPaper] = useState('');
  const [subject, setSubject] = useState('');
  const [year, setYear] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<GsQuestionItem[]>([]);
  const [pyqs, setPyqs] = useState<GsPyqItem[]>([]);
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
    fetch('/api/gs/meta')
      .then((r) => (r.status === 200 ? r.json() : null))
      .then((d) => d && setMeta(d as GsMeta))
      .catch(() => {});
  }, [ready]);

  useEffect(() => {
    if (!ready || !meta) return;
    const ctrl = new AbortController();
    setLoading(true);
    fetch('/api/gs/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({ tab, q, paper, subject, year, page, limit: 30 }),
    })
      .then((r) => r.json())
      .then((d) => {
        setTotal(d.total || 0);
        setTotalPages(d.totalPages || 1);
        if (tab === 'pyqs') setPyqs(d.pyqs || []);
        else setItems(d.items || []);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setLoading(false);
      });
    return () => ctrl.abort();
  }, [ready, meta, tab, q, paper, subject, year, page]);

  if (!ready || !meta) {
    return (
      <div
        className="flex items-center gap-3 rounded-xl border p-8 text-sm"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
      >
        <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} aria-hidden="true" />
        Loading GS Bank (10,279 prompts &amp; 974 PYQs)…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
        <div>
          <h2 className="font-display text-2xl font-semibold">GS Bank &amp; Mains PYQs</h2>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            {meta.totalQuestions.toLocaleString()} extracted GS questions across {meta.totalFiles} PDF booklets plus{' '}
            {meta.totalPyqs.toLocaleString()} official UPSC Mains PYQs.
          </p>
        </div>
        <div className="inline-flex gap-1 rounded-lg p-1" style={{ backgroundColor: 'var(--bg-subtle)' }}>
          <button
            type="button"
            onClick={() => {
              setTab('questions');
              setPage(1);
            }}
            className="cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
            style={tab === 'questions' ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' } : { color: 'var(--text-secondary)' }}
          >
            GS Bank ({meta.totalQuestions.toLocaleString()})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('pyqs');
              setPage(1);
            }}
            className="cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
            style={tab === 'pyqs' ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' } : { color: 'var(--text-secondary)' }}
          >
            UPSC PYQs ({meta.totalPyqs.toLocaleString()})
          </button>
        </div>
      </div>

      <div
        className="grid grid-cols-1 gap-2.5 rounded-lg border p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
          <input
            type="search"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            placeholder="Search GS questions, excerpts, or topics…"
            className="w-full rounded-md border py-2 pr-3 pl-9 text-sm"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
        </div>
        <select
          value={paper}
          onChange={(e) => {
            setPaper(e.target.value);
            setPage(1);
          }}
          className="rounded-md border px-3 py-2 text-sm"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
        >
          <option value="">All Papers</option>
          {meta.papers.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            setPage(1);
          }}
          className="rounded-md border px-3 py-2 text-sm"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
        >
          <option value="">All Subjects</option>
          {meta.subjects.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        {tab === 'pyqs' && (
          <select
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(1);
            }}
            className="rounded-md border px-3 py-2 text-sm"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <option value="">All Years</option>
            {meta.years.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="font-mono-num flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--accent)' }} aria-hidden="true" />}
        {total.toLocaleString()} results · Page {page} of {totalPages}
      </div>

      {tab === 'questions' ? (
        <div className={`space-y-3 ${loading ? 'opacity-65' : ''}`}>
          {items.map((it) => {
            const qId = `gs:${it.id}`;
            const isSel = selectedIds.has(qId);
            return (
              <article
                key={it.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4 sm:p-5"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: isSel ? 'var(--accent)' : 'var(--border-hairline)' }}
              >
                <div className="min-w-0 flex-1 basis-72">
                  <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                    {[it.paper, it.subject, it.qNum, it.fileName, `p.${it.page}`].filter(Boolean).join(' · ')}
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold leading-snug">{it.question}</h3>
                  {it.excerpt && (
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {it.excerpt}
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
                        paper: it.paper,
                        subject: it.subject || it.paper,
                        marks: 10,
                        source: it.fileName,
                        excerpt: it.excerpt || undefined,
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
                  {it.url && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPdf({
                          key: qId,
                          title: `${it.paper} — ${it.fileName}`,
                          subtitle: it.question.slice(0, 120),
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
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className={`space-y-3 ${loading ? 'opacity-65' : ''}`}>
          {pyqs.map((it, idx) => {
            const qId = `pyq:${it.year}:${it.paper}:${it.question.slice(0, 36)}`;
            const isSel = selectedIds.has(qId);
            const marksNum = Number((it.marks || '').match(/\d+/)?.[0]) || 10;
            return (
              <article
                key={`${it.year}-${idx}`}
                className="flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4 sm:p-5"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: isSel ? 'var(--accent)' : 'var(--border-hairline)' }}
              >
                <div className="min-w-0 flex-1 basis-72">
                  <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                    {[it.year, it.paper, it.topic, it.marks ? `${it.marks} marks` : ''].filter(Boolean).join(' · ')}
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold leading-snug">{it.question}</h3>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onToggleSelect({
                      id: qId,
                      text: it.question,
                      paper: it.paper,
                      subject: it.topic || it.paper,
                      marks: marksNum >= 13 ? 15 : 10,
                      year: it.year || undefined,
                      source: `UPSC PYQ${it.year ? ` ${it.year}` : ''}`,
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
