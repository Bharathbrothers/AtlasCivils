import { useEffect, useMemo, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import type { EssayResponse, PreviewTarget } from '../types';

interface EssayViewProps {
  ready: boolean;
  onOpenPdf: (target: PreviewTarget) => void;
}

export function EssayView({ ready, onOpenPdf }: EssayViewProps) {
  const [data, setData] = useState<EssayResponse | null>(null);
  const [tab, setTab] = useState<'essays' | 'pyqs'>('essays');
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('');

  useEffect(() => {
    if (!ready) return;
    fetch('/api/essay')
      .then((r) => (r.status === 200 ? r.json() : null))
      .then((d) => d && setData(d as EssayResponse))
      .catch(() => {});
  }, [ready]);

  const years = useMemo(() => {
    if (!data) return [];
    return [...new Set(data.pyqs.map((p) => p.year).filter(Boolean))].sort((a, b) => b - a);
  }, [data]);

  const filteredEssays = useMemo(() => {
    if (!data) return [];
    const ql = query.trim().toLowerCase();
    return data.essays.filter(
      (e) =>
        !ql ||
        e.title.toLowerCase().includes(ql) ||
        e.question.toLowerCase().includes(ql) ||
        e.similar.some(([s]) => s.toLowerCase().includes(ql)),
    );
  }, [data, query]);

  const filteredPyqs = useMemo(() => {
    if (!data) return [];
    const ql = query.trim().toLowerCase();
    const yNum = Number(year) || 0;
    return data.pyqs.filter((p) => {
      if (yNum && p.year !== yNum) return false;
      if (ql && !p.question.toLowerCase().includes(ql) && !p.categories.some(([c]) => c.toLowerCase().includes(ql)))
        return false;
      return true;
    });
  }, [data, query, year]);

  if (!ready || !data) {
    return (
      <div
        className="flex items-center gap-3 rounded-xl border p-8 text-sm"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
      >
        <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} aria-hidden="true" />
        Loading Essay Topper Sheet (306 booklets &amp; 96 PYQs)…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
        <div>
          <h2 className="font-display text-2xl font-semibold">Essay Topper Sheet</h2>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            {data.essays.length} topper essay booklets (Handwritten &amp; Typed copies) plus {data.pyqs.length} UPSC Essay
            PYQs.
          </p>
        </div>
        <div className="inline-flex gap-1 rounded-lg p-1" style={{ backgroundColor: 'var(--bg-subtle)' }}>
          <button
            type="button"
            onClick={() => setTab('essays')}
            className="cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
            style={tab === 'essays' ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' } : { color: 'var(--text-secondary)' }}
          >
            Topper Essays ({data.essays.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('pyqs')}
            className="cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
            style={tab === 'pyqs' ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' } : { color: 'var(--text-secondary)' }}
          >
            Essay PYQs ({data.pyqs.length})
          </button>
        </div>
      </div>

      <div
        className="flex flex-wrap gap-2.5 rounded-lg border p-3"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search essay topic, quote, or theme…"
            className="w-full rounded-md border py-2 pr-3 pl-9 text-sm"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
        </div>
        {tab === 'pyqs' && (
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="rounded-md border px-3 py-2 text-sm"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <option value="">All Years</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        )}
      </div>

      {tab === 'essays' ? (
        <div className="space-y-3">
          {filteredEssays.map((e) => (
            <article
              key={e.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4 sm:p-5"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="min-w-0 flex-1 basis-72">
                <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                  {e.title} · {e.fn}
                </div>
                <h3 className="mt-1.5 text-base font-semibold leading-snug">{e.question || e.title}</h3>
                {e.similar.length > 0 && (
                  <p className="mt-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Related prompt: {e.similar[0][0]}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {e.hwUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPdf({
                        key: `essay-hw:${e.id}`,
                        title: `${e.title} — Handwritten`,
                        subtitle: e.question,
                        url: e.hwUrl,
                        page: 1,
                        isDrive: true,
                        isLegacyVision: false,
                      })
                    }
                    className="cursor-pointer rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    Handwritten
                  </button>
                )}
                {e.tyUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPdf({
                        key: `essay-ty:${e.id}`,
                        title: `${e.title} — Typed`,
                        subtitle: e.question,
                        url: e.tyUrl,
                        page: 1,
                        isDrive: true,
                        isLegacyVision: false,
                      })
                    }
                    className="cursor-pointer rounded-md border px-3.5 py-2 text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  >
                    Typed Copy
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPyqs.map((p, idx) => (
            <article
              key={`${p.year}-${idx}`}
              className="rounded-lg border p-4 sm:p-5"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                {[p.year, ...p.categories.map(([c]) => c)].filter(Boolean).join(' · ')}
              </div>
              <h3 className="mt-1.5 text-base font-semibold leading-snug">{p.question}</h3>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
