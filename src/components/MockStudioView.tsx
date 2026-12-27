import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  ExternalLink,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  ArchiveMeta,
  MockSessionRecord,
  PracticeQuestion,
  PracticeSubjectsMeta,
  PracticeTestType,
  PreviewTarget,
  StudyMode,
  StudyPace,
} from '../types';
import {
  PACE_OPTIONS,
  STUDY_MODES,
  estimateQuestionMinutes,
  estimateSetBreakdown,
  estimateTopicMinutes,
  formatClock,
  formatDuration,
} from '../utils/studyTime';
import type { ActiveMockConfig } from './MockRunner';

interface MockStudioViewProps {
  meta: ArchiveMeta | null;
  gsReady: boolean;
  queue: PracticeQuestion[];
  selectedTopicIds: string[];
  history: MockSessionRecord[];
  activeModes: StudyMode[];
  activePace: StudyPace;
  onChangeModes: (modes: StudyMode[]) => void;
  onChangePace: (pace: StudyPace) => void;
  onToggleQuestion: (q: PracticeQuestion) => void;
  onAddManyQuestions: (qs: PracticeQuestion[]) => void;
  onUpdateMarks: (id: string, marks: number) => void;
  onClearQueue: () => void;
  onToggleTopicId: (id: string) => void;
  onClearTopics: () => void;
  onStartSession: (cfg: ActiveMockConfig) => void;
  onOpenPdf: (target: PreviewTarget) => void;
  onDeleteHistory: (id: string) => void;
  onToast: (msg: string) => void;
}

const TEST_PRESETS: Array<{
  id: PracticeTestType;
  label: string;
  desc: string;
  defaultCount: number;
  writeHint: string;
  brainstormHint: string;
}> = [
  {
    id: 'full',
    label: 'Full-Length GS Mock',
    desc: '20 questions (10 × 10m + 10 × 15m) in authentic Mains order.',
    defaultCount: 20,
    writeHint: '3 hr write',
    brainstormHint: '50 min brainstorm',
  },
  {
    id: 'half',
    label: 'Half-Length GS Mock',
    desc: '10 questions (5 × 10m + 5 × 15m) for focused mid-week stamina.',
    defaultCount: 10,
    writeHint: '1 hr 30 min write',
    brainstormHint: '25 min brainstorm',
  },
  {
    id: 'subject',
    label: 'Subject-Wise Test',
    desc: 'Pick any GS paper and subject to target weak areas systematically.',
    defaultCount: 10,
    writeHint: 'Configurable',
    brainstormHint: '20–30 min brainstorm',
  },
  {
    id: 'topic',
    label: 'Syllabus Topic Drill',
    desc: 'Select an official syllabus topic and drill real prompts tied to it.',
    defaultCount: 8,
    writeHint: 'Configurable',
    brainstormHint: '15–25 min brainstorm',
  },
  {
    id: 'pyq',
    label: 'Official Mains PYQs',
    desc: 'Timed set drawn straight from previous-year UPSC Mains papers.',
    defaultCount: 10,
    writeHint: '1 hr 30 min write',
    brainstormHint: '25 min brainstorm',
  },
  {
    id: 'brainstorm',
    label: 'Rapid Brainstorm Sprint',
    desc: 'Short on time? Outline intro, dimensions, cases & way forward only.',
    defaultCount: 8,
    writeHint: 'Outline only',
    brainstormHint: '20 min sprint',
  },
  {
    id: 'essay',
    label: 'Essay Practice Set',
    desc: 'Pick 1 or 2 real essay themes with direct links to topper copies.',
    defaultCount: 2,
    writeHint: '2 hr 30 min write',
    brainstormHint: '24 min brainstorm',
  },
];

export function MockStudioView({
  meta,
  gsReady,
  queue,
  selectedTopicIds,
  history,
  activeModes,
  activePace,
  onChangeModes,
  onChangePace,
  onToggleQuestion,
  onAddManyQuestions,
  onUpdateMarks,
  onClearQueue,
  onToggleTopicId,
  onClearTopics,
  onStartSession,
  onOpenPdf,
  onDeleteHistory,
  onToast,
}: MockStudioViewProps) {
  const [tab, setTab] = useState<'generator' | 'queue' | 'history'>('generator');
  const [subjectsMeta, setSubjectsMeta] = useState<PracticeSubjectsMeta | null>(null);

  // Generator controls
  const [testType, setTestType] = useState<PracticeTestType>('half');
  const [paper, setPaper] = useState('');
  const [subject, setSubject] = useState('');
  const [topicId, setTopicId] = useState('');
  const [year, setYear] = useState('');
  const [count, setCount] = useState(10);
  const [kw, setKw] = useState('');
  const [generating, setGenerating] = useState(false);
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewQuestions, setPreviewQuestions] = useState<PracticeQuestion[]>([]);

  // Topic estimator filter
  const [topicFilterPaper, setTopicFilterPaper] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  useEffect(() => {
    if (!gsReady) return;
    fetch('/api/practice/subjects')
      .then((r) => (r.status === 200 ? r.json() : null))
      .then((d) => d && setSubjectsMeta(d as PracticeSubjectsMeta))
      .catch(() => {});
  }, [gsReady]);

  const toggleMode = (mode: StudyMode) => {
    if (activeModes.includes(mode)) {
      if (activeModes.length === 1) return; // keep at least one active
      onChangeModes(activeModes.filter((m) => m !== mode));
    } else {
      onChangeModes([...activeModes, mode]);
    }
  };

  const applyPreset = (presetId: PracticeTestType) => {
    setTestType(presetId);
    const preset = TEST_PRESETS.find((p) => p.id === presetId);
    if (preset) setCount(preset.defaultCount);
    if (presetId === 'brainstorm') {
      onChangeModes(['brainstorm']);
    } else if (presetId === 'full' || presetId === 'half') {
      onChangeModes(['write']);
    }
    setPreviewQuestions([]);
    setPreviewTitle('');
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await fetch('/api/practice/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testType, paper, subject, topicId, year, count, q: kw }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setPreviewTitle(data.title || 'Practice Test');
      setPreviewQuestions(Array.isArray(data.questions) ? data.questions : []);
    } catch {
      onToast('Could not generate a test set right now. Please try again.');
    } finally {
      setGenerating(false);
    }
  };

  const filteredSubjects = useMemo(() => {
    if (!subjectsMeta) return [];
    const raw = paper ? subjectsMeta.subjects.filter((s) => s.paper === paper) : subjectsMeta.subjects;
    const seen = new Set<string>();
    return raw.filter((s) => {
      if (seen.has(s.name)) return false;
      seen.add(s.name);
      return true;
    });
  }, [subjectsMeta, paper]);

  const filteredSyllabusTopics = useMemo(() => {
    if (!meta) return [];
    return topicFilterPaper
      ? meta.syllabusNodes.filter((n) => n.paper === topicFilterPaper)
      : meta.syllabusNodes;
  }, [meta, topicFilterPaper]);

  const queueBreakdown = useMemo(
    () => estimateSetBreakdown(queue, activeModes, activePace),
    [queue, activeModes, activePace],
  );

  const topicsEstMinutes = useMemo(
    () => estimateTopicMinutes(selectedTopicIds.length, activeModes, activePace),
    [selectedTopicIds.length, activeModes, activePace],
  );

  const previewBreakdown = useMemo(
    () => estimateSetBreakdown(previewQuestions, activeModes, activePace),
    [previewQuestions, activeModes, activePace],
  );

  const totalCombinedQueueMinutes = queueBreakdown.totalMinutes + topicsEstMinutes;

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-wrap items-end justify-between gap-4 border-b pb-5" style={{ borderColor: 'var(--border-hairline)' }}>
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            Mock &amp; Brainstorm Studio
          </h1>
          <p className="mt-1.5 max-w-[68ch] text-sm" style={{ color: 'var(--text-secondary)' }}>
            Estimate how long any set of questions or syllabus topics takes across brainstorming, reading, revising,
            recalling, and full writing—then launch a timed mock or a rapid outline sprint when short on time.
          </p>
        </div>
        <div
          className="inline-flex flex-wrap gap-1 rounded-lg p-1"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
          role="tablist"
          aria-label="Studio sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'generator'}
            onClick={() => setTab('generator')}
            className="cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
            style={tab === 'generator' ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' } : { color: 'var(--text-secondary)' }}
          >
            Test Generator
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'queue'}
            onClick={() => setTab('queue')}
            className="font-mono-num cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
            style={tab === 'queue' ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' } : { color: 'var(--text-secondary)' }}
          >
            Queue &amp; Topics ({queue.length + selectedTopicIds.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            onClick={() => setTab('history')}
            className="font-mono-num cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
            style={tab === 'history' ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' } : { color: 'var(--text-secondary)' }}
          >
            Saved Sessions ({history.length})
          </button>
        </div>
      </section>

      {/* Shared Study Mode & Pace Bar */}
      <section
        className="rounded-xl border p-4 sm:p-5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              Combine study modes to estimate duration
            </div>
            <div className="flex flex-wrap gap-2">
              {STUDY_MODES.map((m) => {
                const active = activeModes.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleMode(m.id)}
                    title={m.shortDesc}
                    className="cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors"
                    style={
                      active
                        ? { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--accent-fg)' }
                        : { backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
                    }
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Per 10m / 15m question: Brainstorm 2 / 3 min · Read 4 / 6 min · Revise 2 / 3 min · Recall 2.5 / 3.5 min · Write 7 / 11 min
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              Your pace
            </div>
            <div className="inline-flex flex-wrap gap-1 rounded-lg p-1" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              {PACE_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChangePace(p.id)}
                  title={p.desc}
                  className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                  style={
                    activePace === p.id
                      ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* TAB 1: TEST GENERATOR */}
      {tab === 'generator' && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {TEST_PRESETS.map((preset) => {
              const active = testType === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className="flex cursor-pointer flex-col justify-between rounded-xl border p-4 text-left transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                  }}
                >
                  <div>
                    <div className="text-sm font-semibold" style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}>
                      {preset.label}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {preset.desc}
                    </p>
                  </div>
                  <div className="font-mono-num mt-3 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {preset.writeHint} · {preset.brainstormHint}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Generator Filters */}
          <section
            className="space-y-4 rounded-xl border p-5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {testType !== 'essay' && testType !== 'topic' && (
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    Paper
                  </label>
                  <select
                    value={paper}
                    onChange={(e) => {
                      setPaper(e.target.value);
                      setSubject('');
                    }}
                    className="w-full rounded-md border px-3 py-2 text-sm"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  >
                    <option value="">All GS Papers</option>
                    {(subjectsMeta?.papers || ['GS1', 'GS2', 'GS3', 'GS4']).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(testType === 'subject' || testType === 'pyq') && (
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    Subject
                  </label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-md border px-3 py-2 text-sm"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  >
                    <option value="">All Subjects</option>
                    {filteredSubjects.map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.name} ({s.count})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {testType === 'topic' && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    Syllabus Topic
                  </label>
                  <select
                    value={topicId}
                    onChange={(e) => setTopicId(e.target.value)}
                    className="w-full rounded-md border px-3 py-2 text-sm"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  >
                    <option value="">Select a syllabus topic…</option>
                    {(meta?.syllabusNodes || []).map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.label.length > 70 ? `${n.label.slice(0, 67)}…` : n.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {testType === 'pyq' && (
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    Year
                  </label>
                  <select
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="w-full rounded-md border px-3 py-2 text-sm"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  >
                    <option value="">All Years</option>
                    {(subjectsMeta?.pyqYears || []).map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  Questions count
                </label>
                <select
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-full rounded-md border px-3 py-2 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                >
                  {(testType === 'essay' ? [1, 2, 3, 4] : [3, 5, 8, 10, 12, 15, 20]).map((n) => (
                    <option key={n} value={n}>
                      {n} {testType === 'essay' ? (n === 1 ? 'essay' : 'essays') : 'questions'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  Keyword (optional)
                </label>
                <input
                  type="text"
                  value={kw}
                  onChange={(e) => setKw(e.target.value)}
                  placeholder="e.g. federalism, inflation, ethics…"
                  className="w-full rounded-md border px-3 py-2 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={generating || !gsReady}
                onClick={() => void handleGenerate()}
                className="inline-flex cursor-pointer items-center gap-2 rounded-md px-5 py-2.5 text-sm font-medium whitespace-nowrap disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                )}
                {previewQuestions.length ? 'Regenerate Set' : 'Build Question Set'}
              </button>
              {!gsReady && (
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Preparing question bank…
                </span>
              )}
            </div>
          </section>

          {/* Generated Set Preview with Live Time Matrix */}
          {previewQuestions.length > 0 && (
            <section
              className="space-y-5 rounded-xl border p-5 sm:p-6"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
                <div>
                  <h2 className="font-display text-xl font-semibold">{previewTitle}</h2>
                  <p className="font-mono-num mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                    {previewQuestions.length} questions · Selected modes total:{' '}
                    <strong style={{ color: 'var(--accent)' }}>{formatDuration(previewBreakdown.totalMinutes)}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onStartSession({
                        title: previewTitle,
                        testType,
                        modes: ['brainstorm'],
                        pace: activePace,
                        questions: previewQuestions,
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-4 py-2 text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
                  >
                    <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                    Rapid Brainstorm ({formatDuration(previewBreakdown.byMode.brainstorm)})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartSession({
                        title: previewTitle,
                        testType,
                        modes: activeModes,
                        pace: activePace,
                        questions: previewQuestions,
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-4 py-2 text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Start Timed Mock ({formatDuration(previewBreakdown.totalMinutes)})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onAddManyQuestions(previewQuestions);
                      onToast(`Added ${previewQuestions.length} questions to your queue.`);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Save to Queue
                  </button>
                </div>
              </div>

              {/* All 5 modes comparison row */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {STUDY_MODES.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border p-3"
                    style={{
                      backgroundColor: activeModes.includes(m.id) ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      borderColor: activeModes.includes(m.id) ? 'var(--accent)' : 'var(--border-hairline)',
                    }}
                  >
                    <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                      {m.label}
                    </div>
                    <div
                      className="font-mono-num mt-0.5 text-sm font-semibold"
                      style={{ color: activeModes.includes(m.id) ? 'var(--accent)' : 'var(--text-primary)' }}
                    >
                      {formatDuration(previewBreakdown.byMode[m.id])}
                    </div>
                  </div>
                ))}
              </div>

              <ol className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                {previewQuestions.map((q, i) => (
                  <li key={q.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Q{i + 1} · {q.paper} · {q.subject} · {q.marks}m
                        {q.year ? ` · ${q.year}` : ''} · est. {formatDuration(estimateQuestionMinutes(q.marks, activeModes, activePace))}
                      </div>
                      <p className="mt-1 text-sm leading-snug">{q.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: SELECTED QUEUE & SYLLABUS TOPICS ESTIMATOR */}
      {tab === 'queue' && (
        <div className="space-y-6">
          {/* Summary Card */}
          <section
            className="space-y-4 rounded-xl border p-5 sm:p-6"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  Total estimated time ({activeModes.map((m) => STUDY_MODES.find((x) => x.id === m)?.label).join(' + ')})
                </div>
                <div className="font-display font-mono-num mt-1 text-3xl font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {formatDuration(totalCombinedQueueMinutes)}
                </div>
                <div className="font-mono-num mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {queue.length} selected {queue.length === 1 ? 'question' : 'questions'} ({formatDuration(queueBreakdown.totalMinutes)}) ·{' '}
                  {selectedTopicIds.length} syllabus {selectedTopicIds.length === 1 ? 'topic' : 'topics'} ({formatDuration(topicsEstMinutes)})
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={queue.length === 0}
                  onClick={() =>
                    onStartSession({
                      title: `Custom Brainstorm (${queue.length} Qs)`,
                      testType: 'custom',
                      modes: ['brainstorm'],
                      pace: activePace,
                      questions: queue,
                    })
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-4 py-2 text-xs font-medium whitespace-nowrap disabled:opacity-45"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
                >
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  Brainstorm Only ({formatDuration(queueBreakdown.byMode.brainstorm)})
                </button>
                <button
                  type="button"
                  disabled={queue.length === 0}
                  onClick={() =>
                    onStartSession({
                      title: `Custom Practice Set (${queue.length} Qs)`,
                      testType: 'custom',
                      modes: activeModes,
                      pace: activePace,
                      questions: queue,
                    })
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-4 py-2 text-xs font-medium whitespace-nowrap disabled:opacity-45"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Start Selected Set
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-5">
              {STUDY_MODES.map((m) => {
                const mins = queueBreakdown.byMode[m.id];
                return (
                  <div
                    key={m.id}
                    className="rounded-lg border p-3"
                    style={{
                      backgroundColor: activeModes.includes(m.id) ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      borderColor: activeModes.includes(m.id) ? 'var(--accent)' : 'var(--border-hairline)',
                    }}
                  >
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {m.label}
                    </div>
                    <div className="font-mono-num mt-0.5 text-sm font-semibold">
                      {formatDuration(mins)}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Selected Questions List */}
          <section
            className="rounded-xl border p-5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <h3 className="text-sm font-semibold">Selected questions ({queue.length})</h3>
              {queue.length > 0 && (
                <button
                  type="button"
                  onClick={onClearQueue}
                  className="cursor-pointer text-xs font-medium hover:underline"
                  style={{ color: 'var(--danger)' }}
                >
                  Clear queue
                </button>
              )}
            </div>

            {queue.length === 0 ? (
              <p className="py-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                Select questions in Toppers, GS Bank, or Sociology using &ldquo;+ Select&rdquo;, or build a set from the Test Generator tab.
              </p>
            ) : (
              <ul className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                {queue.map((q, i) => (
                  <li key={q.id} className="flex flex-wrap items-start justify-between gap-3 py-3.5">
                    <div className="min-w-0 flex-1 basis-64">
                      <div className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Q{i + 1} · {q.paper} · {q.subject} · est.{' '}
                        {formatDuration(estimateQuestionMinutes(q.marks, activeModes, activePace))}
                      </div>
                      <p className="mt-1 text-sm font-medium leading-snug">{q.text}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Marks for question ${i + 1}`}
                        value={q.marks}
                        onChange={(e) => onUpdateMarks(q.id, Number(e.target.value))}
                        className="rounded-md border px-2 py-1 text-xs"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      >
                        <option value={10}>10 marks</option>
                        <option value={15}>15 marks</option>
                        <option value={125}>Essay</option>
                      </select>
                      {q.url && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPdf({
                              key: `q:${q.id}`,
                              title: `${q.paper} — ${q.source || 'Copy'}`,
                              subtitle: q.text.slice(0, 120),
                              url: q.url!,
                              page: q.page || 1,
                              isDrive: Boolean(q.isDrive),
                              isLegacyVision: Boolean(q.isLegacyVision),
                            })
                          }
                          className="cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap"
                          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--accent)' }}
                        >
                          p.{q.page || 1}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleQuestion(q)}
                        aria-label="Remove question"
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Syllabus Topics Quick Estimator */}
          <section
            className="rounded-xl border p-5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <div>
                <h3 className="text-sm font-semibold">Syllabus topic time estimator</h3>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Check the syllabus topics you plan to cover today (each estimated at 1 ten-marker + 1 fifteen-marker worth of active study).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter syllabus paper"
                  value={topicFilterPaper}
                  onChange={(e) => setTopicFilterPaper(e.target.value)}
                  className="rounded-md border px-2.5 py-1.5 text-xs"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                >
                  <option value="">All Papers</option>
                  {(meta?.papers || ['GS1', 'GS2', 'GS3', 'GS4']).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                {selectedTopicIds.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearTopics}
                    className="cursor-pointer text-xs font-medium hover:underline"
                    style={{ color: 'var(--danger)' }}
                  >
                    Clear ({selectedTopicIds.length})
                  </button>
                )}
              </div>
            </div>

            <div className="mt-3 grid max-h-80 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredSyllabusTopics.map((node) => {
                const checked = selectedTopicIds.includes(node.id);
                return (
                  <label
                    key={node.id}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 text-xs transition-colors"
                    style={{
                      backgroundColor: checked ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      borderColor: checked ? 'var(--accent)' : 'var(--border-hairline)',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleTopicId(node.id)}
                      className="mt-0.5 accent-[#1c3f87]"
                    />
                    <span className="leading-snug" style={{ color: 'var(--text-primary)' }}>
                      <strong className="font-mono-num mr-1.5" style={{ color: 'var(--text-muted)' }}>
                        {node.paper}
                      </strong>
                      {node.title}
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: SAVED SESSIONS & BRAINSTORM OUTLINES */}
      {tab === 'history' && (
        <section className="space-y-3">
          {history.length === 0 ? (
            <div
              className="rounded-xl border p-8 text-center text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
            >
              No saved mock or brainstorm sessions yet. Run a session and save it to revisit your outlines before the exam.
            </div>
          ) : (
            history.map((rec) => {
              const expanded = expandedHistoryId === rec.id;
              return (
                <article
                  key={rec.id}
                  className="rounded-xl border p-5"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                        {new Date(rec.createdAt).toLocaleDateString()} · {rec.modes.join(' + ')} ·{' '}
                        {formatClock(rec.actualSeconds)} spent (est. {formatDuration(rec.estimatedSeconds / 60)})
                      </div>
                      <h3 className="mt-1 text-base font-semibold">{rec.title}</h3>
                      <div className="font-mono-num mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {rec.attemptedCount} completed · {rec.flaggedCount} flagged · {rec.skippedCount} skipped
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedHistoryId(expanded ? null : rec.id)}
                        className="cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      >
                        {expanded ? 'Hide Outlines' : 'Review Outlines'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHistory(rec.id)}
                        aria-label="Delete session"
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="mt-4 space-y-3 border-t pt-4" style={{ borderColor: 'var(--border-hairline)' }}>
                      {rec.items.map((item, i) => (
                        <div
                          key={item.question.id}
                          className="rounded-lg border p-3.5 text-xs"
                          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-num" style={{ color: 'var(--text-muted)' }}>
                              <Clock className="mr-1 inline h-3 w-3" aria-hidden="true" />
                              Q{i + 1} · {item.question.paper} · {item.question.marks}m · {formatClock(item.secondsSpent)}
                            </span>
                            {item.question.url && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenPdf({
                                    key: `hist:${item.question.id}`,
                                    title: `${item.question.paper} — ${item.question.source || 'Copy'}`,
                                    subtitle: item.question.text.slice(0, 120),
                                    url: item.question.url!,
                                    page: item.question.page || 1,
                                    isDrive: Boolean(item.question.isDrive),
                                    isLegacyVision: Boolean(item.question.isLegacyVision),
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1 font-medium hover:underline"
                                style={{ color: 'var(--accent)' }}
                              >
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                Copy p.{item.question.page || 1}
                              </button>
                            )}
                          </div>
                          <p className="mt-1.5 text-sm font-medium">{item.question.text}</p>
                          {(item.outline.intro || item.outline.dimensions || item.outline.examples || item.outline.conclusion || item.outline.notes) && (
                            <div className="mt-2 space-y-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                              {item.outline.intro && <div><strong>Intro:</strong> {item.outline.intro}</div>}
                              {item.outline.dimensions && <div className="whitespace-pre-line"><strong>Dimensions:</strong> {item.outline.dimensions}</div>}
                              {item.outline.examples && <div><strong>Cases/Data:</strong> {item.outline.examples}</div>}
                              {item.outline.conclusion && <div><strong>Way forward:</strong> {item.outline.conclusion}</div>}
                              {item.outline.notes && <div className="whitespace-pre-line"><strong>Notes:</strong> {item.outline.notes}</div>}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}
    </div>
  );
}
