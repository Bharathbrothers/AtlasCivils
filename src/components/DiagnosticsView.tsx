import { Download, RefreshCw } from 'lucide-react';
import type { ArchiveMeta } from '../types';
import { downloadApiFile } from '../utils/download';

interface DiagnosticsViewProps {
  meta: ArchiveMeta;
  exportsEnabled: boolean;
  onRefreshCache: () => void;
  onToast?: (msg: string) => void;
}

const ROOT_CAUSES = [
  {
    title: '01. Sequential 14.6 MB waterfall download',
    detail:
      'Original toppers.html fetched copies (1.6 MB), then syllabus (34 KB), then questions (12.9 MB) one after another instead of in parallel. Fixed by loading datasets in parallel and caching an indexed copy on the server.',
  },
  {
    title: '02. Silent loading with broken Content-Length math',
    detail:
      'GitHub Pages serves JSON compressed (gzip/brotli), so Content-Length is missing or smaller than the decoded byte stream. Fixed with a real progress bar, spinner, elapsed timer, and per-file transfer status table.',
  },
  {
    title: '03. Non-Drive PDFs never tried inline page rendering',
    detail:
      '6,950 of 7,979 PDFs (87%) are publisher PDFs (NextIAS, VisionIAS, ForumIAS, Vajiram). Fixed with a Range-supporting PDF proxy and PDF.js canvas reader that opens the exact answer page in-app.',
  },
  {
    title: '04. Google Drive /preview ignores #page=N',
    detail:
      'All 1,029 Google Drive links opened in /preview#page=N, dropping users on page 1. This viewer proxies Drive PDFs into PDF.js for exact page jumps, with a clickable Booklet Question Index sidebar.',
  },
];

export function DiagnosticsView({ meta, exportsEnabled, onRefreshCache, onToast }: DiagnosticsViewProps) {
  return (
    <div className="space-y-8">
      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-6"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <h2 className="font-display text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
            {exportsEnabled ? 'Export CivilsAtlas for GitHub Pages or Node.js' : 'Archive status & PDF diagnostics'}
          </h2>
          <p className="mt-1 max-w-2xl text-sm" style={{ color: 'var(--text-secondary)' }}>
            {exportsEnabled
              ? 'Visible only in your dev preview. Use GitHub Pages ZIP to upload and publish directly on GitHub Pages (zero server, all 8 JSON datasets, enhanced Sociology & Optionals filters, .nojekyll, and Code.gs).'
              : 'Live breakdown of PDF booklet hosts, exact-page streaming support, and archive fixes.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onRefreshCache}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-4 py-2 text-sm font-medium whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh Cache
          </button>
          {exportsEnabled && (
            <>
              <button
                type="button"
                onClick={() => void downloadApiFile('/api/fixed-toppers.html', 'toppers.html', 'text/html', onToast)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-4 py-2 text-sm font-medium whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                toppers.html
              </button>
              <button
                type="button"
                onClick={() => void downloadApiFile('/api/code.gs', 'Code.gs', 'text/plain', onToast)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-4 py-2 text-sm font-medium whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Code.gs
              </button>
              <button
                type="button"
                onClick={() =>
                  void downloadApiFile('/api/pdf-proxy-worker.js', 'pdf-proxy-worker.js', 'javascript', onToast)
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-4 py-2 text-sm font-medium whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                pdf-proxy-worker.js
              </button>
              <button
                type="button"
                onClick={() =>
                  void downloadApiFile(
                    '/api/download-production.zip',
                    'CivilsAtlas-Production.zip',
                    'application/zip',
                    onToast,
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-4 py-2 text-sm font-medium whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Node Server ZIP
              </button>
              <button
                type="button"
                onClick={() =>
                  void downloadApiFile(
                    '/api/download-github-pages.zip',
                    'CivilsAtlas-GitHubPages.zip',
                    'application/zip',
                    onToast,
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-4 py-2 text-sm font-medium whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Full GitHub Pages ZIP
              </button>
              <button
                type="button"
                onClick={() =>
                  void downloadApiFile(
                    '/api/download-gh-patch.zip',
                    'CivilsAtlas-GH-Patch.zip',
                    'application/zip',
                    onToast,
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Patch ZIP (Changed Files)
              </button>
            </>
          )}
        </div>
      </div>

      <section>
        <h3 className="font-display text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
          Issues fixed from original BePrep V2
        </h3>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {ROOT_CAUSES.map((item) => (
            <div
              key={item.title}
              className="rounded-lg border p-5"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <h4 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                {item.title}
              </h4>
              <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
            Live PDF host breakdown
          </h3>
          <span className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
            {meta.stats.uniqueUrls.toLocaleString()} unique booklets · {meta.stats.directPdfUrls.toLocaleString()} direct PDFs ·{' '}
            {meta.stats.driveUrls.toLocaleString()} Drive · {meta.stats.legacyVisionUrls.toLocaleString()} legacy 403
          </span>
        </div>

        <div
          className="mt-3 overflow-x-auto rounded-lg border"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr
                className="border-b text-xs font-medium"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
              >
                <th className="px-4 py-3">Host</th>
                <th className="px-4 py-3 text-right">Booklets</th>
                <th className="px-4 py-3 text-right">Questions</th>
                <th className="px-4 py-3">Handling</th>
              </tr>
            </thead>
            <tbody>
              {meta.hosts.map((h) => (
                <tr key={h.host} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-hairline)' }}>
                  <td className="font-mono-num px-4 py-3 text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                    {h.host}
                  </td>
                  <td className="font-mono-num px-4 py-3 text-right text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {h.uniqueUrls.toLocaleString()}
                  </td>
                  <td className="font-mono-num px-4 py-3 text-right text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {h.questionRows.toLocaleString()}
                  </td>
                  <td
                    className="px-4 py-3 text-xs"
                    style={{ color: h.category === 'legacy-403' ? 'var(--review)' : 'var(--text-secondary)' }}
                  >
                    {h.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
