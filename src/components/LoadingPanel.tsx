import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import type { FileLoadProgress, LoadStatusResponse } from '../types';

interface LoadingPanelProps {
  status: LoadStatusResponse | null;
  onRetry: (forceRefresh: boolean) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatElapsed(ms: number): string {
  const secs = Math.max(0, Math.floor(ms / 1000));
  if (secs < 60) return `${secs}s elapsed`;
  const mins = Math.floor(secs / 60);
  return `${mins}m ${secs % 60}s elapsed`;
}

function statusLabel(state: FileLoadProgress['status']): string {
  switch (state) {
    case 'ready':
      return 'Ready';
    case 'downloading':
      return 'Downloading';
    case 'cached':
      return 'Opening cache';
    case 'parsing':
      return 'Parsing JSON';
    case 'error':
      return 'Failed';
    default:
      return 'Waiting';
  }
}

export function LoadingPanel({ status, onRetry }: LoadingPanelProps) {
  const isError = status?.phase === 'error';
  const pct = status?.overallPercent ?? 0;
  const files = status?.files ?? [];

  return (
    <div
      className="rounded-lg border p-6 sm:p-8"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: isError ? 'var(--danger-border)' : 'var(--border-hairline)',
      }}
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {isError ? (
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0"
              style={{ color: 'var(--danger)' }}
              aria-hidden="true"
            />
          ) : (
            <Loader2
              className="mt-0.5 h-5 w-5 shrink-0 animate-spin"
              style={{ color: 'var(--accent)' }}
              aria-hidden="true"
            />
          )}
          <div>
            <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              {isError ? 'Archive loading failed' : status?.message || 'Connecting to BePrep V2 archive…'}
            </h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
              {isError
                ? status?.error || 'Could not retrieve the dataset JSON files from GitHub.'
                : 'Downloading all 3 JSON datasets in parallel and indexing questions server-side so searches stay fast.'}
            </p>
          </div>
        </div>

        <div className="font-mono-num text-right text-xs" style={{ color: 'var(--text-muted)' }}>
          <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
            {isError ? 'Stopped' : `${pct}%`}
          </div>
          <div>{status ? formatElapsed(status.elapsedMs) : '0s elapsed'}</div>
        </div>
      </div>

      {!isError && (
        <div
          className="mt-5 h-2 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
        >
          <div
            className={`h-full rounded-full transition-all duration-200 ${pct <= 0 ? 'animate-indeterminate' : ''}`}
            style={{
              backgroundColor: 'var(--accent)',
              width: pct > 0 ? `${Math.max(4, Math.min(100, pct))}%` : undefined,
            }}
          />
        </div>
      )}

      {files.length > 0 && (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr
                className="border-b text-xs font-medium"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
              >
                <th className="py-2 pr-4">Dataset file</th>
                <th className="py-2 pr-4">State</th>
                <th className="py-2 pr-4">Transferred</th>
                <th className="py-2 text-right">Progress</th>
              </tr>
            </thead>
            <tbody>
              {files.map((f) => (
                <tr
                  key={f.name}
                  className="border-b last:border-b-0"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <td className="py-2.5 pr-4">
                    <div className="font-medium" style={{ color: 'var(--text-primary)' }}>
                      {f.label}
                    </div>
                    <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                      {f.name}
                    </div>
                  </td>
                  <td className="py-2.5 pr-4 text-xs font-medium">
                    <span
                      className="inline-flex items-center gap-1.5"
                      style={{
                        color:
                          f.status === 'ready'
                            ? 'var(--done)'
                            : f.status === 'error'
                              ? 'var(--danger)'
                              : 'var(--text-secondary)',
                      }}
                    >
                      {f.status === 'ready' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                      {f.status === 'downloading' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                      {statusLabel(f.status)}
                    </span>
                  </td>
                  <td className="font-mono-num py-2.5 pr-4 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {f.receivedBytes > 0
                      ? `${formatBytes(f.receivedBytes)}${f.status === 'downloading' && f.totalBytes > f.receivedBytes ? ` / ~${formatBytes(f.totalBytes)}` : ''}`
                      : '—'}
                  </td>
                  <td className="font-mono-num py-2.5 text-right text-xs" style={{ color: 'var(--text-primary)' }}>
                    {f.status === 'ready' ? '100%' : f.percent !== null && f.receivedBytes > 0 ? `${f.percent}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {status?.phase === 'indexing' && status.totalRows > 0 && (
        <p className="font-mono-num mt-4 text-xs" style={{ color: 'var(--text-muted)' }}>
          Indexed {status.indexedRows.toLocaleString()} / {status.totalRows.toLocaleString()} extracted questions
        </p>
      )}

      {isError && (
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onRetry(false)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry Loading
          </button>
          <button
            type="button"
            onClick={() => onRetry(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            Clear Cache &amp; Redownload
          </button>
        </div>
      )}
    </div>
  );
}
