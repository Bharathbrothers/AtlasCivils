import { useMemo, useState } from 'react';
import {
  Ban,
  Bookmark,
  Check,
  Clock,
  Download,
  ExternalLink,
  Link2Off,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AppView,
  ArchiveMeta,
  MockSessionRecord,
  PracticeQuestion,
  PreviewTarget,
  ProgressMap,
  ProgressStatus,
  StudyMode,
  StudyPace,
} from '../types';
import {
  classifyProgressKey,
  isQuestionProgressKey,
  type ClassifiedProgressKey,
  type ProgressItemMeta,
  type ProgressMetaMap,
} from '../utils/progressMeta';
import { estimateSetBreakdown, formatDuration } from '../utils/studyTime';

const LAST_SYNC_KEY = 'civilsatlas-last-sync-at';
const GS_KEY = 'upsc-progress';

interface ProgressDashboardViewProps {
  meta: ArchiveMeta | null;
  progress: ProgressMap;
  progressMeta: ProgressMetaMap;
  studyQueue: PracticeQuestion[];
  mockHistory: MockSessionRecord[];
  selectedTopicIds: string[];
  activeModes: StudyMode[];
  activePace: StudyPace;
  onSetStatus: (key: string, next: ProgressStatus) => void;
  onToggleBrokenPdf?: (key: string, url: string, meta?: ProgressItemMeta) => void;
  onOpenSync: () => void;
  onOpenPdf: (target: PreviewTarget) => void;
  onNavigate: (view: AppView) => void;
  onExportJson: () => void;
  onImportJsonFile: (file: File | undefined) => void;
  lastSyncAt?: string;
  autoSyncEnabled?: boolean;
}

const MODULE_ORDER: Array<ClassifiedProgressKey['module']> = [
  'Topper Questions',
  'Topper Booklets',
  'Optional Questions',
  'Optional Booklets',
  'Sociology Questions',
  'Sociology Booklets',
  'GS Bank',
  'Essay',
  'Mock & Studio',
  'Other',
];

function isDriveUrl(url: string): boolean {
  return /drive\.google\.com/i.test(url);
}

function isLegacyVisionUrl(url: string): boolean {
  return /^https?:\/\/cdn\.visionias\.in\/toppersanswerbooklet\//i.test(url);
}

function countGsLocalEntries(): number {
  try {
    const raw = localStorage.getItem(GS_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? Object.keys(parsed).length
      : 0;
  } catch {
    return 0;
  }
}

function countPrefixedLocalKeys(prefix: string): number {
  let count = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) count++;
    }
  } catch {
    // ignore
  }
  return count;
}

function readLastSyncAt(): string {
  try {
    return localStorage.getItem(LAST_SYNC_KEY) || '';
  } catch {
    return '';
  }
}

export function ProgressDashboardView({
  meta,
  progress,
  progressMeta,
  studyQueue,
  mockHistory,
  selectedTopicIds,
  activeModes,
  activePace,
  onSetStatus,
  onToggleBrokenPdf,
  onOpenSync,
  onOpenPdf,
  onNavigate,
  onExportJson,
  onImportJsonFile,
  lastSyncAt: lastSyncAtProp,
  autoSyncEnabled,
}: ProgressDashboardViewProps) {
  const [search, setSearch] = useState('');
  const [modFilter, setModFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'' | 'done' | 'review' | 'na' | 'broken'>('');

  const lastSyncAt = lastSyncAtProp || readLastSyncAt();
  const gsLocalCount = useMemo(() => countGsLocalEntries(), [progress, lastSyncAt]);
  const prelimsKeyCount = useMemo(() => countPrefixedLocalKeys('pre-'), [progress, lastSyncAt]);
  const socExtraKeyCount = useMemo(() => countPrefixedLocalKeys('soc-'), [progress, lastSyncAt]);

  const queueEstimate = useMemo(
    () => estimateSetBreakdown(studyQueue, activeModes, activePace),
    [studyQueue, activeModes, activePace],
  );

  const { rows, totalsByModule, doneTotal, reviewTotal, naTotal, brokenTotal, doneByUnit } = useMemo(() => {
    const byMod: Record<string, { done: number; review: number; na: number; broken: number }> = {};
    for (const m of MODULE_ORDER) byMod[m] = { done: 0, review: 0, na: 0, broken: 0 };
    const unitDone = { question: 0, booklet: 0, essay: 0, item: 0 };

    const list: Array<{
      key: string;
      status: ProgressStatus;
      date: string;
      module: ClassifiedProgressKey['module'];
      label: string;
      subtitle: string;
      url: string;
      page: number;
    }> = [];

    let d = 0;
    let r = 0;
    let n = 0;
    let b = 0;
    for (const [k, raw] of Object.entries(progress)) {
      const s =
        typeof raw === 'string'
          ? (raw as string)
          : raw && typeof raw === 'object'
            ? String(raw.s || '')
            : '';
      if (s !== 'done' && s !== 'review' && s !== 'na' && s !== 'broken') continue;
      const date =
        raw && typeof raw === 'object' && typeof raw.d === 'string' ? raw.d : '';
      const itemMeta = progressMeta[k];
      const info = classifyProgressKey(k, itemMeta);
      const bucket = byMod[info.module] || byMod.Other;
      if (s === 'done') {
        d++;
        bucket.done++;
        unitDone[info.unit] = (unitDone[info.unit] || 0) + 1;
      } else if (s === 'review') {
        r++;
        bucket.review++;
      } else if (s === 'na') {
        n++;
        bucket.na++;
      } else {
        b++;
        bucket.broken++;
      }
      list.push({
        key: k,
        status: s,
        date,
        module: info.module,
        label: info.label,
        subtitle: itemMeta?.subtitle || '',
        url: info.url,
        page: Number(itemMeta?.page || info.page || 1),
      });
    }

    list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.label.localeCompare(b.label));
    return {
      rows: list,
      totalsByModule: byMod,
      doneTotal: d,
      reviewTotal: r,
      naTotal: n,
      brokenTotal: b,
      doneByUnit: unitDone,
    };
  }, [progress, progressMeta]);

  const mockTotals = useMemo(() => {
    let actualSec = 0;
    let attempted = 0;
    let totalQs = 0;
    let notesCount = 0;
    for (const s of mockHistory) {
      actualSec += Number(s.actualSeconds || 0);
      attempted += Number(s.attemptedCount || 0);
      const items = Array.isArray(s.items) ? s.items : [];
      totalQs += items.length;
      for (const it of items) {
        const o = it.outline;
        if (o && (o.intro || o.dimensions || o.examples || o.conclusion || o.notes)) {
          notesCount++;
        }
      }
    }
    return { actualSec, attempted, totalQs, notesCount };
  }, [mockHistory]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (modFilter && row.module !== modFilter) return false;
      if (statusFilter && row.status !== statusFilter) return false;
      if (
        q &&
        !`${row.label} ${row.subtitle} ${row.module} ${row.key} ${row.date}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [rows, search, modFilter, statusFilter]);

  const totalMarked = doneTotal + reviewTotal + naTotal + brokenTotal;
  const donePct = totalMarked > 0 ? Math.round((doneTotal / totalMarked) * 100) : 0;
  const practiceMin = Math.round(mockTotals.actualSec / 60);

  const moduleArchiveTotal = (mod: ClassifiedProgressKey['module']): number | null => {
    if (!meta) return null;
    switch (mod) {
      case 'Topper Questions':
        return meta.stats.questions || null;
      case 'Topper Booklets':
        return meta.stats.copies || null;
      case 'GS Bank':
        return meta.stats.gsQuestions || null;
      case 'Sociology Questions':
        return meta.stats.sociologyQuestions || null;
      case 'Sociology Booklets':
        return meta.stats.sociologyFiles || null;
      case 'Optional Questions':
        return null;
      case 'Optional Booklets':
        return meta.stats.optionalBooklets || null;
      case 'Essay':
        return meta.stats.essays || null;
      default:
        return null;
    }
  };

  const moduleUnit = (mod: ClassifiedProgressKey['module'], count: number): string => {
    switch (mod) {
      case 'Topper Questions':
      case 'Optional Questions':
      case 'Sociology Questions':
      case 'GS Bank':
        return count === 1 ? 'question' : 'questions';
      case 'Topper Booklets':
      case 'Optional Booklets':
      case 'Sociology Booklets':
        return count === 1 ? 'booklet' : 'booklets';
      case 'Essay':
        return count === 1 ? 'essay' : 'essays';
      default:
        return count === 1 ? 'item' : 'items';
    }
  };

  const unitSummary = [
    doneByUnit.question > 0 ? `${doneByUnit.question} ${doneByUnit.question === 1 ? 'question' : 'questions'}` : '',
    doneByUnit.booklet > 0 ? `${doneByUnit.booklet} ${doneByUnit.booklet === 1 ? 'booklet' : 'booklets'}` : '',
    doneByUnit.essay > 0 ? `${doneByUnit.essay} ${doneByUnit.essay === 1 ? 'essay' : 'essays'}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="space-y-8">
      {/* Header */}
      <section
        className="flex flex-wrap items-start justify-between gap-4 rounded-xl border p-6"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Progress Dashboard
          </h1>
          <p className="mt-1.5 max-w-[65ch] text-sm" style={{ color: 'var(--text-secondary)' }}>
            Live completion overview from your browser storage, imported JSON backup, or Google Sheet sync.
          </p>
          <p className="font-mono-num mt-2 text-xs" style={{ color: 'var(--text-muted)' }}>
            {lastSyncAt
              ? `Last Google Sheet sync: ${new Date(lastSyncAt).toLocaleString()}${autoSyncEnabled ? ' · Auto-sync on' : ''}`
              : autoSyncEnabled
                ? 'Auto-sync is on — waiting for your next change to push to Google Sheets.'
                : 'Not yet synced to Google Sheets — saving automatically in this browser.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenSync}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Sync with Sheet
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
          <label
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import JSON
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                onImportJsonFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </section>

      {/* KPI Cards */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Completed (Done)
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold" style={{ color: 'var(--done)' }}>
            {doneTotal.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {unitSummary || (totalMarked > 0 ? `${donePct}% of marked items` : 'Mark any item to start')}
          </div>
        </div>

        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Marked for Review
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold" style={{ color: 'var(--review)' }}>
            {reviewTotal.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {[
              naTotal > 0 ? `${naTotal.toLocaleString()} Q N/A` : '',
              brokenTotal > 0 ? `${brokenTotal.toLocaleString()} broken PDF` : '',
            ]
              .filter(Boolean)
              .join(' · ') || 'Flagged to revisit'}
          </div>
        </div>

        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Mock Sessions
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold" style={{ color: 'var(--text-primary)' }}>
            {mockHistory.length}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {mockTotals.attempted} / {mockTotals.totalQs} Qs attempted
          </div>
        </div>

        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Practice Time
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold" style={{ color: 'var(--text-primary)' }}>
            {formatDuration(practiceMin)}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {mockTotals.notesCount} brainstorm outlines
          </div>
        </div>

        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Study Queue
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold" style={{ color: 'var(--accent)' }}>
            {studyQueue.length}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {studyQueue.length > 0 ? `Est. ${formatDuration(queueEstimate.totalMinutes)}` : 'No queued questions'}
          </div>
        </div>

        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Selected Topics
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold" style={{ color: 'var(--text-primary)' }}>
            {selectedTopicIds.length}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Syllabus planner topics
          </div>
        </div>
      </section>

      {/* Module Breakdown */}
      <section
        className="rounded-xl border p-5 sm:p-6"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
            Completion by module
          </h2>
          <span className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
            {totalMarked.toLocaleString()} total marked
            {naTotal > 0 || brokenTotal > 0
              ? ` (${[
                  naTotal > 0 ? `${naTotal.toLocaleString()} Q N/A` : '',
                  brokenTotal > 0 ? `${brokenTotal.toLocaleString()} broken PDF` : '',
                ]
                  .filter(Boolean)
                  .join(', ')})`
              : ''}{' '}
            · {gsLocalCount} GS Bank entries · {prelimsKeyCount} Prelims keys · {socExtraKeyCount} Sociology prefs
          </span>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {MODULE_ORDER.map((mod) => {
            const c = totalsByModule[mod] || { done: 0, review: 0, na: 0, broken: 0 };
            const modTotal = c.done + c.review + c.na + c.broken;
            const archiveMax = moduleArchiveTotal(mod);
            const barBase = Math.max(modTotal, totalMarked > 0 ? totalMarked : 1);
            const doneWidth = Math.round((c.done / barBase) * 100);
            const revWidth = Math.round((c.review / barBase) * 100);
            const extraWidth = Math.round(((c.na + c.broken) / barBase) * 100);

            return (
              <div
                key={mod}
                className="rounded-lg border p-4"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {mod}
                  </span>
                  <span className="font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                    <strong style={{ color: 'var(--done)' }}>{c.done}</strong>{' '}
                    {moduleUnit(mod, c.done)} done ·{' '}
                    <strong style={{ color: 'var(--review)' }}>{c.review}</strong> review
                    {c.na > 0 ? (
                      <>
                        {' '}· <strong style={{ color: 'var(--text-muted)' }}>{c.na}</strong> N/A
                      </>
                    ) : null}
                    {c.broken > 0 ? (
                      <>
                        {' '}· <strong style={{ color: 'var(--text-muted)' }}>{c.broken}</strong> broken
                      </>
                    ) : null}
                    {archiveMax ? (
                      <span style={{ color: 'var(--text-muted)' }}> (of {archiveMax.toLocaleString()})</span>
                    ) : null}
                  </span>
                </div>
                <div
                  className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                >
                  {doneWidth > 0 && (
                    <div
                      className="h-full transition-all"
                      style={{ width: `${doneWidth}%`, backgroundColor: 'var(--done)' }}
                    />
                  )}
                  {revWidth > 0 && (
                    <div
                      className="h-full transition-all"
                      style={{ width: `${revWidth}%`, backgroundColor: 'var(--review)' }}
                    />
                  )}
                  {extraWidth > 0 && (
                    <div
                      className="h-full transition-all"
                      style={{ width: `${extraWidth}%`, backgroundColor: 'var(--border-strong)' }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Mock & Brainstorm Sessions */}
      <section
        className="rounded-xl border p-5 sm:p-6"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
            Recent mock &amp; brainstorm sessions
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium hover:underline"
            style={{ color: 'var(--accent)' }}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Open Mock &amp; Brainstorm Studio
          </button>
        </div>

        {mockHistory.length === 0 ? (
          <p className="mt-4 text-sm" style={{ color: 'var(--text-muted)' }}>
            No saved practice sessions yet. Start a timed mock or brainstorm set from the studio to log your completion and notes here.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Session</th>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 font-medium">Attempted</th>
                  <th className="py-2 pr-3 font-medium">Outlines</th>
                  <th className="py-2 font-medium text-right">Actual / Est</th>
                </tr>
              </thead>
              <tbody>
                {mockHistory.slice(0, 15).map((s) => {
                  const total = s.items?.length || 0;
                  const pct = total > 0 ? Math.round((s.attemptedCount / total) * 100) : 0;
                  const notes = (s.items || []).filter(
                    (it) =>
                      it.outline &&
                      (it.outline.intro ||
                        it.outline.dimensions ||
                        it.outline.examples ||
                        it.outline.conclusion ||
                        it.outline.notes),
                  ).length;
                  return (
                    <tr
                      key={s.id}
                      className="border-b last:border-b-0"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <td className="font-mono-num py-2.5 pr-3 whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                        {String(s.createdAt || '').slice(0, 10)}
                      </td>
                      <td className="py-2.5 pr-3 font-medium" style={{ color: 'var(--text-primary)' }}>
                        {s.title}
                      </td>
                      <td className="py-2.5 pr-3 capitalize" style={{ color: 'var(--text-secondary)' }}>
                        {s.testType}
                      </td>
                      <td className="font-mono-num py-2.5 pr-3" style={{ color: 'var(--text-secondary)' }}>
                        {s.attemptedCount}/{total} ({pct}%)
                      </td>
                      <td className="font-mono-num py-2.5 pr-3" style={{ color: 'var(--text-secondary)' }}>
                        {notes}
                      </td>
                      <td className="font-mono-num py-2.5 text-right whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                        {formatDuration(Math.round((s.actualSeconds || 0) / 60))} /{' '}
                        {formatDuration(Math.round((s.estimatedSeconds || 0) / 60))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Marked Items Table */}
      <section
        className="rounded-xl border p-5 sm:p-6"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
            Marked items ({filteredRows.length.toLocaleString()})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search marked items…"
                className="rounded-md border py-1.5 pr-3 pl-8 text-xs"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <select
              value={modFilter}
              onChange={(e) => setModFilter(e.target.value)}
              aria-label="Filter by module"
              className="rounded-md border px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="">All modules</option>
              {MODULE_ORDER.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as '' | 'done' | 'review' | 'na' | 'broken')}
              aria-label="Filter by status"
              className="rounded-md border px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="">All statuses</option>
              <option value="done">Done</option>
              <option value="review">In Review</option>
              <option value="na">Question N/A</option>
              <option value="broken">Broken PDF Link</option>
            </select>
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <p className="mt-5 text-sm" style={{ color: 'var(--text-muted)' }}>
            {rows.length === 0
              ? 'No items marked yet. Open any booklet or question to mark Done, Review, Question N/A, or Broken PDF Link—or pull your backup from Google Sheets or JSON.'
              : 'No marked items match your current filter.'}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                  <th className="py-2 pr-3 font-medium">Module</th>
                  <th className="py-2 pr-3 font-medium">Item / Booklet</th>
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.slice(0, 150).map((row) => (
                  <tr
                    key={row.key}
                    className="border-b last:border-b-0"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <td className="py-2.5 pr-3 whitespace-nowrap font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {row.module}
                    </td>
                    <td className="max-w-[340px] py-2.5 pr-3">
                      <div className="truncate font-medium" style={{ color: 'var(--text-primary)' }} title={row.label}>
                        {row.label}
                      </div>
                      {row.subtitle && (
                        <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {row.subtitle}
                        </div>
                      )}
                    </td>
                    <td className="font-mono-num py-2.5 pr-3 whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                      {row.date || '—'}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span
                        className="rounded px-2 py-0.5 text-[11px] font-medium"
                        style={
                          row.status === 'done'
                            ? { backgroundColor: 'var(--done-soft)', color: 'var(--done)' }
                            : row.status === 'review'
                              ? { backgroundColor: 'var(--review-soft)', color: 'var(--review)' }
                              : { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)', border: '1px solid var(--border-strong)' }
                        }
                      >
                        {row.status === 'done'
                          ? 'Done'
                          : row.status === 'review'
                            ? 'Review'
                            : row.status === 'na'
                              ? 'Question N/A'
                              : 'Broken PDF'}
                      </span>
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {row.url && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenPdf({
                                key: row.key,
                                title: row.label,
                                subtitle: row.subtitle || row.module,
                                url: row.url,
                                page: row.page || 1,
                                isDrive: isDriveUrl(row.url),
                                isLegacyVision: isLegacyVisionUrl(row.url),
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[11px]"
                            style={{
                              backgroundColor: 'var(--bg-canvas)',
                              borderColor: 'var(--border-hairline)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            Open
                          </button>
                        )}
                        <button
                          type="button"
                          title={row.status === 'done' ? 'Switch to Review' : 'Mark Done'}
                          onClick={() => onSetStatus(row.key, row.status === 'done' ? 'review' : 'done')}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--border-hairline)',
                            color: row.status === 'done' ? 'var(--review)' : 'var(--done)',
                          }}
                        >
                          {row.status === 'done' ? (
                            <Bookmark className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Check className="h-3 w-3" aria-hidden="true" />
                          )}
                        </button>
                        {isQuestionProgressKey(row.key) && row.status !== 'na' && (
                          <button
                            type="button"
                            title="Mark Question N/A (not attempted)"
                            onClick={() => onSetStatus(row.key, 'na')}
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border"
                            style={{
                              backgroundColor: 'var(--bg-canvas)',
                              borderColor: 'var(--border-hairline)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            <Ban className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                        {onToggleBrokenPdf && row.url && row.status !== 'broken' && (
                          <button
                            type="button"
                            title="Mark entire PDF link as broken"
                            onClick={() =>
                              onToggleBrokenPdf(row.key, row.url, {
                                title: row.label,
                                subtitle: `Link not working · ${row.module}`,
                                url: row.url,
                                page: 1,
                              })
                            }
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border"
                            style={{
                              backgroundColor: 'var(--bg-canvas)',
                              borderColor: 'var(--border-hairline)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            <Link2Off className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Remove mark"
                          onClick={() => onSetStatus(row.key, row.status)}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredRows.length > 150 && (
              <p className="mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                Showing first 150 of {filteredRows.length.toLocaleString()} marked items. Use search or filters to narrow down.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
