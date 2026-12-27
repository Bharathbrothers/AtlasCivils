import { ArrowRight, Loader2 } from 'lucide-react';
import type { AppView, ArchiveMeta, LoadStatusResponse } from '../types';

interface LandingViewProps {
  meta: ArchiveMeta | null;
  loadStatus: LoadStatusResponse | null;
  onNavigate: (view: AppView) => void;
}

import heroImg from '../assets/images/hero_civils_library_1798277020117.jpg';
import scriptsImg from '../assets/images/card_answer_scripts_1798277020829.jpg';
import volumesImg from '../assets/images/card_study_volumes_1798277019331.jpg';

const HERO_IMG = heroImg;
const SCRIPTS_IMG = scriptsImg;
const VOLUMES_IMG = volumesImg;

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Frame the answer in minutes',
    detail:
      'Short on time? Pick any topic or PYQ set and run a rapid brainstorm sprint—outline intro, multi-angle dimensions, examples, and way forward in 2–3 minutes per question.',
  },
  {
    num: '02',
    title: 'Learn directly from toppers',
    detail:
      'Compare how rank-holders approached the same prompt side by side and jump straight to the exact handwritten page inside each answer booklet.',
  },
  {
    num: '03',
    title: 'Practise under real exam pacing',
    detail:
      'Build half-length, full-length, or subject-wise mocks with live time estimates across brainstorming, reading, revising, recalling, and full answer writing.',
  },
];

export function LandingView({ meta, loadStatus, onNavigate }: LandingViewProps) {
  const mr = loadStatus?.modulesReady;

  const fmt = (n: number | undefined, fallback: string) =>
    n && n > 0 ? n.toLocaleString() : fallback;

  return (
    <div className="space-y-14 pb-10">
      {/* Asymmetric 2-Column Hero */}
      <section className="grid items-stretch gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-10">
        <div className="flex flex-col justify-center py-2">
          <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Free UPSC CSE preparation workspace · No account needed
          </p>
          <h1
            className="font-display text-balance mt-3 font-semibold tracking-tight"
            style={{
              fontSize: 'clamp(2.25rem, 4.1vw, 3.5rem)',
              lineHeight: 1.07,
              color: 'var(--text-primary)',
            }}
          >
            Think clearer, write faster, and learn directly from toppers.
          </h1>
          <p
            className="mt-5 max-w-[60ch] text-base leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            Read real topper answers on the exact page they were written, practise Mains and Prelims PYQs, and plan
            focused timed sessions—whether you have twenty minutes to brainstorm or three hours for a full mock.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              Start Mock &amp; Brainstorm
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('toppers')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              Browse Topper Copies
            </button>
          </div>

          {loadStatus && !loadStatus.ready && loadStatus.phase !== 'error' && (
            <div
              className="mt-6 flex items-center gap-3 text-xs"
              style={{ color: 'var(--text-muted)' }}
              aria-live="polite"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <span className="font-mono-num">
                Preparing study library ({loadStatus.overallPercent}%)
              </span>
            </div>
          )}
        </div>

        <div
          className="relative min-h-[280px] overflow-hidden rounded-xl border lg:min-h-[380px]"
          style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
        >
          <img
            src={HERO_IMG}
            alt="Sunlit study desk with lined answer sheets, brass fountain pen, and hardcover reference books"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover lg:absolute lg:inset-0"
          />
        </div>
      </section>

      {/* Full-Width 4-Column Quiet Proof Strip */}
      <section
        className="grid grid-cols-2 gap-6 rounded-xl border p-6 sm:grid-cols-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        aria-label="CivilsAtlas library coverage"
      >
        <div>
          <div className="font-mono-num text-2xl font-medium" style={{ color: 'var(--text-primary)' }}>
            {fmt(meta?.stats.questions, '117,288')}
          </div>
          <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Topper answers indexed to page
          </div>
        </div>
        <div>
          <div className="font-mono-num text-2xl font-medium" style={{ color: 'var(--text-primary)' }}>
            {fmt(meta?.stats.gsQuestions, '10,279')}
          </div>
          <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            GS prompts &amp; 974 Mains PYQs
          </div>
        </div>
        <div>
          <div className="font-mono-num text-2xl font-medium" style={{ color: 'var(--text-primary)' }}>
            {fmt(meta?.stats.optionalBooklets, '1,644')}
          </div>
          <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Optional booklets across 14 subjects
          </div>
        </div>
        <div>
          <div className="font-mono-num text-2xl font-medium" style={{ color: 'var(--text-primary)' }}>
            {fmt(meta?.stats.sociologyQuestions, '5,531')}
          </div>
          <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Sociology Qs &amp; Prelims MCQ bank
          </div>
        </div>
      </section>

      {/* Aspirant Method / Pacing Rhythm */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
              Built around how serious aspirants actually prepare
            </h2>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Not every day allows a three-hour mock. Switch effortlessly between rapid brainstorming, active recall,
              reading toppers, and full timed writing.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="cursor-pointer text-sm font-medium underline-offset-4 hover:underline"
            style={{ color: 'var(--accent)' }}
          >
            Estimate your study time
          </button>
        </div>

        <div className="grid gap-6 border-t pt-6 md:grid-cols-3" style={{ borderColor: 'var(--border-hairline)' }}>
          {WORKFLOW_STEPS.map((step) => (
            <div key={step.num} className="space-y-2">
              <div className="font-mono-num text-xs font-medium" style={{ color: 'var(--accent)' }}>
                {step.num}
              </div>
              <h3 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                {step.title}
              </h3>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {step.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Asymmetric Study Modules Grid */}
      <section>
        <div className="mb-6">
          <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
            Everything for Mains and Prelims in one place
          </h2>
          <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Move smoothly from topic discovery to structured thinking, answer writing, and topper comparison.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* 01. Toppers Archive — Wide Featured Card */}
          <button
            type="button"
            onClick={() => onNavigate('toppers')}
            className="group grid cursor-pointer overflow-hidden rounded-xl border text-left transition-colors md:col-span-2 lg:grid-cols-[1.05fr_0.95fr]"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex flex-col justify-between p-6">
              <div>
                <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                  1,952 toppers · GS I–IV &amp; Essay
                </div>
                <h3 className="mt-2 text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
                  01. Topper Answer Copies
                </h3>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Search by syllabus topic, question, or rank-holder. Compare multiple approaches to the same prompt and
                  open the exact handwritten answer page immediately.
                </p>
              </div>
              <div className="mt-5 flex items-center gap-2 text-sm font-medium" style={{ color: 'var(--accent)' }}>
                {mr && !mr.toppers ? 'Loading…' : 'Open Topper Copies'}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </div>
            </div>
            <div className="relative min-h-[200px] overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              <img
                src={SCRIPTS_IMG}
                alt="Open handwritten civil services answer booklet with structured blue ink notes"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </button>

          {/* 02. Mock & Brainstorm Studio */}
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="group flex cursor-pointer flex-col justify-between rounded-xl border p-6 text-left transition-colors"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div>
              <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                Full · Half · Subject · Rapid Brainstorm
              </div>
              <h3 className="mt-2 text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                02. Mock &amp; Brainstorm Studio
              </h3>
              <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Select questions or topics to see real time estimates for brainstorming, reading, revising, recalling,
                and writing—then start a timed session.
              </p>
            </div>
            <div className="mt-5 flex items-center gap-1.5 text-sm font-medium" style={{ color: 'var(--accent)' }}>
              Plan a Session
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </button>

          {/* 03. GS Bank */}
          <button
            type="button"
            onClick={() => onNavigate('gs')}
            className="group flex cursor-pointer flex-col justify-between rounded-xl border p-6 text-left transition-colors"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div>
              <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                10,279 prompts · 974 official PYQs
              </div>
              <h3 className="mt-2 text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                03. GS Bank &amp; Mains PYQs
              </h3>
              <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Filter General Studies questions by paper and subject, read concise answer excerpts, and queue prompts
                straight into your mock plan.
              </p>
            </div>
            <div className="mt-5 flex items-center gap-1.5 text-sm font-medium" style={{ color: 'var(--accent)' }}>
              {mr && !mr.gs ? 'Loading…' : 'Browse GS Bank'}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </button>

          {/* 04. Essay */}
          <button
            type="button"
            onClick={() => onNavigate('essay')}
            className="group flex cursor-pointer flex-col justify-between rounded-xl border p-6 text-left transition-colors"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div>
              <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                306 topper essays · 96 PYQ themes
              </div>
              <h3 className="mt-2 text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                04. Essay Library
              </h3>
              <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Explore handwritten and typed essays alongside past UPSC Essay prompts and recurring philosophical
                themes.
              </p>
            </div>
            <div className="mt-5 flex items-center gap-1.5 text-sm font-medium" style={{ color: 'var(--accent)' }}>
              {mr && !mr.essay ? 'Loading…' : 'Open Essay Library'}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </button>

          {/* 05. Optionals */}
          <button
            type="button"
            onClick={() => onNavigate('optionals')}
            className="group flex cursor-pointer flex-col justify-between rounded-xl border p-6 text-left transition-colors"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div>
              <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                1,644 booklets · 14 subjects
              </div>
              <h3 className="mt-2 text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                05. Optional Subjects
              </h3>
              <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Study high-scoring scripts across PSIR, Geography, Anthropology, Mathematics, History, Sociology, Law,
                and more.
              </p>
            </div>
            <div className="mt-5 flex items-center gap-1.5 text-sm font-medium" style={{ color: 'var(--accent)' }}>
              {mr && !mr.optionals ? 'Loading…' : 'Browse Optionals'}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </button>

          {/* 06. Sociology */}
          <button
            type="button"
            onClick={() => onNavigate('sociology')}
            className="group flex cursor-pointer flex-col justify-between rounded-xl border p-6 text-left transition-colors"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div>
              <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                5,531 questions · 415 booklets
              </div>
              <h3 className="mt-2 text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                06. Sociology Optional
              </h3>
              <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Search Paper I and II questions by thinker, concept, or excerpt and open the exact answer page directly.
              </p>
            </div>
            <div className="mt-5 flex items-center gap-1.5 text-sm font-medium" style={{ color: 'var(--accent)' }}>
              {mr && !mr.sociology ? 'Loading…' : 'Open Sociology'}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </button>

          {/* 07. Prelims PYQ — Wide Card */}
          <button
            type="button"
            onClick={() => onNavigate('prelims')}
            className="group grid cursor-pointer overflow-hidden rounded-xl border text-left transition-colors md:col-span-2 lg:grid-cols-[0.95fr_1.05fr]"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="relative min-h-[200px] overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              <img
                src={VOLUMES_IMG}
                alt="Organized reference books and navy archival folders on an oak shelf"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex flex-col justify-between p-6">
              <div>
                <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                  Topic-wise MCQ practice · Streaks &amp; review
                </div>
                <h3 className="mt-2 text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
                  07. Prelims PYQ Practice
                </h3>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Practise previous-year Prelims questions by subject and year with instant scoring, question palette,
                  and local progress tracking.
                </p>
              </div>
              <div className="mt-5 flex items-center gap-2 text-sm font-medium" style={{ color: 'var(--accent)' }}>
                Start Prelims Practice
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Quiet Aspirant Closing Call-to-Action */}
      <section
        className="flex flex-wrap items-center justify-between gap-6 rounded-xl border p-6 sm:p-8"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-semibold" style={{ color: 'var(--text-primary)' }}>
            Only have 20 minutes today?
          </h2>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Launch a Rapid Brainstorm Sprint on 8 real GS questions—outline intro, key dimensions, examples, and way
            forward without waiting for a full 3-hour slot.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            Open Mock &amp; Brainstorm
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
