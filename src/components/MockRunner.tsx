import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  Pause,
  Play,
  SkipForward,
  X,
} from 'lucide-react';
import type {
  BrainstormOutline,
  MockSessionQuestionResult,
  MockSessionRecord,
  PracticeQuestion,
  PracticeTestType,
  PreviewTarget,
  StudyMode,
  StudyPace,
} from '../types';
import {
  MODE_MAP,
  emptyOutline,
  estimateQuestionMinutes,
  formatClock,
  formatDuration,
} from '../utils/studyTime';

export interface ActiveMockConfig {
  title: string;
  testType: PracticeTestType | 'custom';
  modes: StudyMode[];
  pace: StudyPace;
  questions: PracticeQuestion[];
}

interface MockRunnerProps {
  config: ActiveMockConfig;
  onOpenPdf: (target: PreviewTarget) => void;
  onSaveSession: (record: MockSessionRecord) => void;
  onClose: () => void;
}

const DIMENSION_PROMPTS = [
  'Historical / Context',
  'Constitutional / Legal',
  'Economic Impact',
  'Social / Equity',
  'Institutional / Governance',
  'Ethical Angle',
  'Environment / Tech',
  'Global / Best Practice',
];

export function MockRunner({ config, onOpenPdf, onSaveSession, onClose }: MockRunnerProps) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [finished, setFinished] = useState(false);
  const [revealExcerpt, setRevealExcerpt] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  const perQTargetSeconds = useMemo(
    () =>
      config.questions.map((q) =>
        Math.max(30, Math.round(estimateQuestionMinutes(q.marks || 10, config.modes, config.pace) * 60)),
      ),
    [config.questions, config.modes, config.pace],
  );

  const totalEstimatedSeconds = useMemo(
    () => perQTargetSeconds.reduce((a, b) => a + b, 0),
    [perQTargetSeconds],
  );

  const [secondsSpent, setSecondsSpent] = useState<number[]>(() =>
    config.questions.map(() => 0),
  );
  const [statuses, setStatuses] = useState<Array<'attempted' | 'flagged' | 'skipped'>>(() =>
    config.questions.map(() => 'skipped'),
  );
  const [outlines, setOutlines] = useState<BrainstormOutline[]>(() =>
    config.questions.map(() => emptyOutline()),
  );

  const idxRef = useRef(idx);
  idxRef.current = idx;

  useEffect(() => {
    if (paused || finished) return;
    const timer = window.setInterval(() => {
      setSecondsSpent((prev) => {
        const next = [...prev];
        const i = idxRef.current;
        if (i >= 0 && i < next.length) next[i] = next[i] + 1;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [paused, finished]);

  useEffect(() => {
    setRevealExcerpt(false);
  }, [idx]);

  const currentQ = config.questions[idx];
  const currentOutline = outlines[idx] || emptyOutline();
  const currentStatus = statuses[idx] || 'skipped';
  const currentSpent = secondsSpent[idx] || 0;
  const currentTarget = perQTargetSeconds[idx] || 120;
  const currentRemaining = currentTarget - currentSpent;
  const totalElapsed = secondsSpent.reduce((a, b) => a + b, 0);
  const totalRemaining = totalEstimatedSeconds - totalElapsed;

  const isBrainstormFocused = config.modes.includes('brainstorm');
  const isRecallFocused = config.modes.includes('recall');

  const updateOutlineField = (field: keyof BrainstormOutline, value: string) => {
    setOutlines((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
    if (statuses[idx] === 'skipped' && value.trim().length > 0) {
      setStatuses((prev) => {
        const next = [...prev];
        next[idx] = 'attempted';
        return next;
      });
    }
  };

  const insertDimensionPrompt = (dim: string) => {
    const existing = currentOutline.dimensions;
    const line = `• ${dim}: `;
    const nextVal = existing.trim().length > 0 ? `${existing.trimEnd()}\n${line}` : line;
    updateOutlineField('dimensions', nextVal);
  };

  const setQuestionStatus = (nextStatus: 'attempted' | 'flagged' | 'skipped') => {
    setStatuses((prev) => {
      const next = [...prev];
      next[idx] = nextStatus;
      return next;
    });
  };

  const handleFinish = () => {
    setFinished(true);
    setPaused(true);
  };

  const handleSave = () => {
    if (savedFlag) return;
    const items: MockSessionQuestionResult[] = config.questions.map((q, i) => ({
      question: q,
      status: statuses[i],
      secondsSpent: secondsSpent[i],
      outline: outlines[i],
    }));
    const record: MockSessionRecord = {
      id: `session-${Date.now()}`,
      title: config.title,
      testType: config.testType,
      modes: config.modes,
      pace: config.pace,
      createdAt: new Date().toISOString(),
      estimatedSeconds: totalEstimatedSeconds,
      actualSeconds: totalElapsed,
      attemptedCount: items.filter((x) => x.status === 'attempted').length,
      flaggedCount: items.filter((x) => x.status === 'flagged').length,
      skippedCount: items.filter((x) => x.status === 'skipped').length,
      items,
    };
    onSaveSession(record);
    setSavedFlag(true);
  };

  const attemptedCount = statuses.filter((s) => s === 'attempted').length;
  const flaggedCount = statuses.filter((s) => s === 'flagged').length;
  const skippedCount = statuses.filter((s) => s === 'skipped').length;
  const modeLabel = config.modes.map((m) => MODE_MAP[m].label).join(' + ');

  if (finished) {
    const avgSec = config.questions.length ? Math.round(totalElapsed / config.questions.length) : 0;
    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(14, 17, 22, 0.72)' }}
        role="dialog"
        aria-modal="true"
        aria-label="Session summary"
      >
        <div
          className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border shadow-2xl"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
        >
          <div
            className="flex items-center justify-between border-b px-6 py-4"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div>
              <h2 className="font-display text-2xl font-semibold">Session complete</h2>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                {config.title} · {modeLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close session summary"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto p-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-lg border p-4" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}>
                <div className="font-mono-num text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {formatClock(totalElapsed)}
                </div>
                <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Time spent (est. {formatDuration(totalEstimatedSeconds / 60)})
                </div>
              </div>
              <div className="rounded-lg border p-4" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}>
                <div className="font-mono-num text-xl font-semibold" style={{ color: 'var(--done)' }}>
                  {attemptedCount}
                </div>
                <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Completed
                </div>
              </div>
              <div className="rounded-lg border p-4" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}>
                <div className="font-mono-num text-xl font-semibold" style={{ color: 'var(--review)' }}>
                  {flaggedCount}
                </div>
                <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Flagged to revise
                </div>
              </div>
              <div className="rounded-lg border p-4" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}>
                <div className="font-mono-num text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {formatClock(avgSec)}
                </div>
                <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Average per Q ({skippedCount} skipped)
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Question-by-question review
              </h3>
              {config.questions.map((q, i) => {
                const st = statuses[i];
                const ol = outlines[i];
                const hasNotes = Boolean(ol.intro || ol.dimensions || ol.examples || ol.conclusion || ol.notes);
                return (
                  <div
                    key={q.id}
                    className="rounded-lg border p-4"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                        Q{i + 1} · {q.paper} · {q.marks}m · {formatClock(secondsSpent[i])} ·{' '}
                        <span
                          style={{
                            color: st === 'attempted' ? 'var(--done)' : st === 'flagged' ? 'var(--review)' : 'var(--text-muted)',
                          }}
                        >
                          {st === 'attempted' ? 'Completed' : st === 'flagged' ? 'Needs revision' : 'Skipped'}
                        </span>
                      </div>
                      {q.url && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPdf({
                              key: `mock:${q.id}`,
                              title: `${q.paper} — ${q.source || 'Reference Copy'}`,
                              subtitle: q.text.slice(0, 120),
                              url: q.url!,
                              page: q.page || 1,
                              isDrive: Boolean(q.isDrive),
                              isLegacyVision: Boolean(q.isLegacyVision),
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium hover:underline"
                          style={{ color: 'var(--accent)' }}
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          Open copy p.{q.page || 1}
                        </button>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm font-medium leading-snug">{q.text}</p>
                    {hasNotes && (
                      <div className="mt-2.5 space-y-1 border-t pt-2 text-xs leading-relaxed" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}>
                        {ol.intro && (
                          <div>
                            <strong style={{ color: 'var(--text-primary)' }}>Intro:</strong> {ol.intro}
                          </div>
                        )}
                        {ol.dimensions && (
                          <div className="whitespace-pre-line">
                            <strong style={{ color: 'var(--text-primary)' }}>Dimensions:</strong> {ol.dimensions}
                          </div>
                        )}
                        {ol.examples && (
                          <div>
                            <strong style={{ color: 'var(--text-primary)' }}>Examples / Data:</strong> {ol.examples}
                          </div>
                        )}
                        {ol.conclusion && (
                          <div>
                            <strong style={{ color: 'var(--text-primary)' }}>Way forward:</strong> {ol.conclusion}
                          </div>
                        )}
                        {ol.notes && (
                          <div className="whitespace-pre-line">
                            <strong style={{ color: 'var(--text-primary)' }}>Notes:</strong> {ol.notes}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-3 border-t px-6 py-4"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <button
              type="button"
              onClick={() => {
                setFinished(false);
                setPaused(false);
              }}
              className="cursor-pointer rounded-md border px-4 py-2 text-xs font-medium"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
            >
              Resume Session
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleSave}
                disabled={savedFlag}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-4 py-2 text-xs font-medium disabled:opacity-70"
                style={
                  savedFlag
                    ? { backgroundColor: 'var(--done-soft)', borderColor: 'var(--done-border)', color: 'var(--done)' }
                    : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                }
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {savedFlag ? 'Saved to History' : 'Save Outlines & Session'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-md px-4 py-2 text-xs font-medium"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Timed practice runner"
    >
      {/* Top Focus Toolbar */}
      <header
        className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-6"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{config.title}</div>
          <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
            Question {idx + 1} of {config.questions.length} · {modeLabel}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="text-right">
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {currentRemaining >= 0 ? 'This Q target' : 'Over target'}
            </div>
            <div
              className="font-mono-num text-sm font-semibold"
              style={{
                color:
                  currentRemaining < 0
                    ? 'var(--danger)'
                    : currentRemaining <= 60
                      ? 'var(--review)'
                      : 'var(--text-primary)',
              }}
            >
              {currentRemaining < 0 ? '+' : ''}
              {formatClock(Math.abs(currentRemaining))}
            </div>
          </div>

          <div className="h-6 w-px" style={{ backgroundColor: 'var(--border-hairline)' }} aria-hidden="true" />

          <div className="text-right">
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {totalRemaining >= 0 ? 'Session left' : 'Overtime'}
            </div>
            <div className="font-mono-num text-sm font-semibold" style={{ color: totalRemaining < 0 ? 'var(--danger)' : 'var(--accent)' }}>
              {totalRemaining < 0 ? '+' : ''}
              {formatClock(Math.abs(totalRemaining))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            {paused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
            {paused ? 'Resume' : 'Pause'}
          </button>

          <button
            type="button"
            onClick={handleFinish}
            className="cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            Finish &amp; Review
          </button>
        </div>
      </header>

      {/* Main Split Stage */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-3xl space-y-6">
            {/* Question Prompt */}
            <section
              className="rounded-xl border p-5 sm:p-6"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="font-mono-num flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                <span>
                  {[
                    `Q${idx + 1}`,
                    currentQ.paper,
                    currentQ.subject,
                    `${currentQ.marks} marks`,
                    currentQ.year ? `${currentQ.year}` : '',
                    `Target ${formatDuration(currentTarget / 60)}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {paused && (
                  <span style={{ color: 'var(--review)', fontWeight: 600 }}>Timer paused</span>
                )}
              </div>
              <h2 className="mt-3 text-lg font-semibold leading-relaxed sm:text-xl">
                {currentQ.text}
              </h2>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {currentQ.excerpt && (
                  <button
                    type="button"
                    onClick={() => setRevealExcerpt((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  >
                    {revealExcerpt ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                    {revealExcerpt ? 'Hide Reference Excerpt' : 'Reveal Reference Excerpt'}
                  </button>
                )}
                {currentQ.url && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPdf({
                        key: `mock:${currentQ.id}`,
                        title: `${currentQ.paper} — ${currentQ.source || 'Topper Copy'}`,
                        subtitle: currentQ.text.slice(0, 120),
                        url: currentQ.url!,
                        page: currentQ.page || 1,
                        isDrive: Boolean(currentQ.isDrive),
                        isLegacyVision: Boolean(currentQ.isLegacyVision),
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Check Topper Copy p.{currentQ.page || 1}
                  </button>
                )}
              </div>

              {revealExcerpt && currentQ.excerpt && (
                <div
                  className="mt-4 rounded-lg border p-4 text-sm leading-relaxed"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                >
                  <div className="mb-1 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Reference excerpt from booklet
                  </div>
                  {currentQ.excerpt}
                </div>
              )}
            </section>

            {/* Brainstorm Outline Builder (always shown in brainstorm/recall or expandable) */}
            {isBrainstormFocused || isRecallFocused ? (
              <section
                className="space-y-4 rounded-xl border p-5 sm:p-6"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Rapid answer skeleton
                    </h3>
                    <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                      Short on time? Jot keywords and dimensions instead of full prose.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DIMENSION_PROMPTS.map((dim) => (
                      <button
                        key={dim}
                        type="button"
                        onClick={() => insertDimensionPrompt(dim)}
                        className="cursor-pointer rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        + {dim}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    1. Intro / Definition / Opening Data
                  </label>
                  <textarea
                    rows={2}
                    value={currentOutline.intro}
                    onChange={(e) => updateOutlineField('intro', e.target.value)}
                    placeholder="Define the core term, cite a recent report, committee, or constitutional article…"
                    className="w-full rounded-md border p-2.5 text-sm leading-relaxed"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    2. Core Dimensions &amp; Arguments
                  </label>
                  <textarea
                    rows={4}
                    value={currentOutline.dimensions}
                    onChange={(e) => updateOutlineField('dimensions', e.target.value)}
                    placeholder="Bullet the 4–6 key dimensions (click quick-angle buttons above to seed headings)…"
                    className="w-full rounded-md border p-2.5 text-sm leading-relaxed"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      3. Case Studies, Data &amp; Committees
                    </label>
                    <textarea
                      rows={3}
                      value={currentOutline.examples}
                      onChange={(e) => updateOutlineField('examples', e.target.value)}
                      placeholder="Facts, judgments, schemes, global examples…"
                      className="w-full rounded-md border p-2.5 text-sm leading-relaxed"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      4. Way Forward &amp; Conclusion
                    </label>
                    <textarea
                      rows={3}
                      value={currentOutline.conclusion}
                      onChange={(e) => updateOutlineField('conclusion', e.target.value)}
                      placeholder="Balanced closing line, SDG/DPSPs/long-term vision…"
                      className="w-full rounded-md border p-2.5 text-sm leading-relaxed"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </div>
                </div>
              </section>
            ) : (
              <section
                className="space-y-3 rounded-xl border p-5 sm:p-6"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Rough notes / self-evaluation
                </div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Write your full answer on paper to build real exam stamina, and capture missed points or structure notes here.
                </p>
                <textarea
                  rows={6}
                  value={currentOutline.notes}
                  onChange={(e) => updateOutlineField('notes', e.target.value)}
                  placeholder="Optional rough points, value additions, or self-review notes after writing on paper…"
                  className="w-full rounded-md border p-3 text-sm leading-relaxed"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
              </section>
            )}

            {/* Action & Navigation Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQuestionStatus(currentStatus === 'attempted' ? 'skipped' : 'attempted')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium whitespace-nowrap"
                  style={
                    currentStatus === 'attempted'
                      ? { backgroundColor: 'var(--done-soft)', borderColor: 'var(--done-border)', color: 'var(--done)' }
                      : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }
                  }
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {currentStatus === 'attempted' ? 'Completed' : 'Mark Completed'}
                </button>
                <button
                  type="button"
                  onClick={() => setQuestionStatus(currentStatus === 'flagged' ? 'skipped' : 'flagged')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium whitespace-nowrap"
                  style={
                    currentStatus === 'flagged'
                      ? { backgroundColor: 'var(--review-soft)', borderColor: 'var(--review-border)', color: 'var(--review)' }
                      : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }
                  }
                >
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                  {currentStatus === 'flagged' ? 'Flagged' : 'Flag to Revise'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => setIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-3.5 py-2 text-xs font-medium disabled:opacity-40"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>
                {idx < config.questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setIdx((i) => Math.min(config.questions.length - 1, i + 1))}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md px-4 py-2 text-xs font-medium"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    Next Q
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleFinish}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md px-4 py-2 text-xs font-medium"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                    Finish Test
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Question Palette Sidebar */}
        <aside
          className="hidden w-72 shrink-0 flex-col border-l lg:flex"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="border-b px-4 py-3 text-xs font-semibold" style={{ borderColor: 'var(--border-hairline)' }}>
            Question palette
          </div>
          <div className="grid grid-cols-5 gap-2 p-4">
            {config.questions.map((q, i) => {
              const st = statuses[i];
              const isCur = i === idx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setIdx(i)}
                  className="font-mono-num flex h-10 cursor-pointer items-center justify-center rounded-md border text-xs font-medium transition-colors"
                  style={
                    isCur
                      ? { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--accent-fg)' }
                      : st === 'attempted'
                        ? { backgroundColor: 'var(--done-soft)', borderColor: 'var(--done-border)', color: 'var(--done)' }
                        : st === 'flagged'
                          ? { backgroundColor: 'var(--review-soft)', borderColor: 'var(--review-border)', color: 'var(--review)' }
                          : { backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
                  }
                  aria-label={`Jump to question ${i + 1} (${st})`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <div className="mt-auto space-y-2 border-t p-4 text-xs" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}>
            <div className="flex justify-between">
              <span>Completed</span>
              <span className="font-mono-num font-medium" style={{ color: 'var(--done)' }}>{attemptedCount}</span>
            </div>
            <div className="flex justify-between">
              <span>Flagged</span>
              <span className="font-mono-num font-medium" style={{ color: 'var(--review)' }}>{flaggedCount}</span>
            </div>
            <div className="flex justify-between">
              <span>Unattempted</span>
              <span className="font-mono-num font-medium">{skippedCount}</span>
            </div>
            <div className="flex justify-between border-t pt-2" style={{ borderColor: 'var(--border-hairline)' }}>
              <span>Elapsed</span>
              <span className="font-mono-num font-medium">{formatClock(totalElapsed)}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
