import { ExternalLink } from 'lucide-react';

export function PrelimsView() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
            Prelims PYQ Practice
          </h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Self-contained MCQ practice suite from V2/prelims/index.html with streaks, heatmaps, and topic filters.
          </p>
        </div>
        <a
          href="./prelims/index.html"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium whitespace-nowrap"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          Open Fullscreen
        </a>
      </div>
      <div
        className="overflow-hidden rounded-xl border"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <iframe
          src="./prelims/index.html"
          title="CivilsAtlas Prelims PYQ Practice"
          className="h-[78dvh] min-h-[540px] w-full border-0"
        />
      </div>
    </div>
  );
}
