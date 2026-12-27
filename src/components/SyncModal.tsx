import { useEffect, useState } from 'react';
import { Copy, Download, RefreshCw, X } from 'lucide-react';
import type { MockSessionRecord, PracticeQuestion, ProgressMap } from '../types';
import {
  HISTORY_STORAGE_KEY,
  QUEUE_STORAGE_KEY,
  SYLLABUS_SELECTION_KEY,
} from '../utils/studyTime';
import { downloadApiFile } from '../utils/download';
import { getConfiguredPdfProxyUrl, saveConfiguredPdfProxyUrl } from '../utils/pdfProxy';
import { PROGRESS_META_KEY, type ProgressMetaMap } from '../utils/progressMeta';

const TOPPERS_KEY = 'upsc-toppers-progress';
const GS_KEY = 'upsc-progress';
const SYNC_URL_KEY = 'bp-open-sync-url';
const SYNC_TOKEN_KEY = 'bp-open-sync-token';
const LAST_SYNC_KEY = 'civilsatlas-last-sync-at';

export interface RestoredSyncBundle {
  toppersProgress?: ProgressMap;
  progressMeta?: ProgressMetaMap;
  studyQueue?: PracticeQuestion[];
  mockHistory?: MockSessionRecord[];
  selectedTopicIds?: string[];
}

interface SyncModalProps {
  open: boolean;
  progress: ProgressMap;
  progressMeta: ProgressMetaMap;
  studyQueue: PracticeQuestion[];
  mockHistory: MockSessionRecord[];
  selectedTopicIds: string[];
  onImport: (next: ProgressMap) => void;
  onRestoreBundle?: (bundle: RestoredSyncBundle) => void;
  onOpenDashboard?: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function SyncModal({
  open,
  progress,
  progressMeta,
  studyQueue,
  mockHistory,
  selectedTopicIds,
  onImport,
  onRestoreBundle,
  onOpenDashboard,
  onClose,
  onToast,
}: SyncModalProps) {
  const [syncUrl, setSyncUrl] = useState('');
  const [syncToken, setSyncToken] = useState('');
  const [lastSyncAt, setLastSyncAt] = useState('');
  const [proxyUrl, setProxyUrl] = useState('');
  const [feedback, setFeedback] = useState('');
  const [feedbackError, setFeedbackError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copyBusy, setCopyBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    try {
      setSyncUrl(localStorage.getItem(SYNC_URL_KEY) || '');
      setSyncToken(localStorage.getItem(SYNC_TOKEN_KEY) || '');
      setLastSyncAt(localStorage.getItem(LAST_SYNC_KEY) || '');
      setProxyUrl(getConfiguredPdfProxyUrl());
    } catch {
      // ignore
    }
    setFeedback('');
    setFeedbackError(false);
  }, [open]);

  if (!open) return null;

  const setStatus = (msg: string, isError = false) => {
    setFeedback(msg);
    setFeedbackError(isError);
  };

  const recordLastSync = (iso?: string) => {
    const val = iso || new Date().toISOString();
    setLastSyncAt(val);
    try {
      localStorage.setItem(LAST_SYNC_KEY, val);
    } catch {
      // ignore
    }
  };

  const collectExport = (): Record<string, unknown> => {
    let gsData: Record<string, unknown> = {};
    try {
      const raw = localStorage.getItem(GS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          gsData = parsed as Record<string, unknown>;
        }
      }
    } catch {
      // ignore
    }
    const out: Record<string, unknown> = {
      exportedAt: new Date().toISOString(),
      [TOPPERS_KEY]: progress,
      [PROGRESS_META_KEY]: progressMeta,
      [GS_KEY]: gsData,
      [QUEUE_STORAGE_KEY]: studyQueue,
      [HISTORY_STORAGE_KEY]: mockHistory,
      [SYLLABUS_SELECTION_KEY]: selectedTopicIds,
    };
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('pre-') || k.startsWith('soc-'))) {
          out[k] = localStorage.getItem(k);
        }
      }
    } catch {
      // ignore
    }
    return out;
  };

  const applyImportedPayload = (payload: Record<string, unknown>) => {
    const bundle: RestoredSyncBundle = {};

    if (payload[TOPPERS_KEY] && typeof payload[TOPPERS_KEY] === 'object' && !Array.isArray(payload[TOPPERS_KEY])) {
      bundle.toppersProgress = payload[TOPPERS_KEY] as ProgressMap;
      onImport(bundle.toppersProgress);
    }

    if (
      payload[PROGRESS_META_KEY] &&
      typeof payload[PROGRESS_META_KEY] === 'object' &&
      !Array.isArray(payload[PROGRESS_META_KEY])
    ) {
      bundle.progressMeta = payload[PROGRESS_META_KEY] as ProgressMetaMap;
    }

    if (payload[GS_KEY] && typeof payload[GS_KEY] === 'object' && !Array.isArray(payload[GS_KEY])) {
      try {
        const existingRaw = localStorage.getItem(GS_KEY);
        const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
        const mergedGs = { ...existing, ...(payload[GS_KEY] as Record<string, unknown>) };
        localStorage.setItem(GS_KEY, JSON.stringify(mergedGs));
      } catch {
        // ignore
      }
    }

    if (Array.isArray(payload[QUEUE_STORAGE_KEY])) {
      bundle.studyQueue = payload[QUEUE_STORAGE_KEY] as PracticeQuestion[];
    }

    if (Array.isArray(payload[HISTORY_STORAGE_KEY])) {
      bundle.mockHistory = payload[HISTORY_STORAGE_KEY] as MockSessionRecord[];
    }

    if (Array.isArray(payload[SYLLABUS_SELECTION_KEY])) {
      bundle.selectedTopicIds = (payload[SYLLABUS_SELECTION_KEY] as unknown[]).map(String);
    }

    try {
      for (const [k, v] of Object.entries(payload)) {
        if ((k.startsWith('pre-') || k.startsWith('soc-')) && typeof v === 'string') {
          localStorage.setItem(k, v);
        }
      }
    } catch {
      // ignore
    }

    if (onRestoreBundle) {
      onRestoreBundle(bundle);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(collectExport(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civilsatlas-progress-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast('Exported progress JSON.');
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setStatus('Invalid progress JSON structure.', true);
        return;
      }
      applyImportedPayload(parsed);
      setStatus('Progress imported and merged.');
      onToast('Progress restored from JSON.');
    } catch {
      setStatus('Invalid JSON file.', true);
    }
  };

  const validateSyncUrl = (): string | null => {
    const trimmed = syncUrl.trim();
    if (!trimmed.startsWith('https://script.google.com/')) {
      setStatus('Enter a valid Apps Script /exec URL (starts with https://script.google.com/).', true);
      return null;
    }
    try {
      localStorage.setItem(SYNC_URL_KEY, trimmed);
      localStorage.setItem(SYNC_TOKEN_KEY, syncToken.trim());
    } catch {
      // ignore
    }
    return trimmed;
  };

  const handleTest = async () => {
    const trimmed = validateSyncUrl();
    if (!trimmed) return;
    setBusy(true);
    setStatus('Testing connection…');
    try {
      const res = await fetch(trimmed, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'ping', token: syncToken.trim() }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        tokenConfigured?: boolean;
      };
      if (!res.ok || j.ok === false) throw new Error(j.error || `HTTP ${res.status}`);
      setStatus(
        j.tokenConfigured
          ? 'Connected and token verified.'
          : 'Connected. Consider setting SYNC_TOKEN in Script Properties for privacy.',
      );
    } catch (err) {
      setStatus(`Connection failed: ${err instanceof Error ? err.message : String(err)}`, true);
    } finally {
      setBusy(false);
    }
  };

  const handlePush = async () => {
    const trimmed = validateSyncUrl();
    if (!trimmed) return;
    setBusy(true);
    setStatus('Pushing progress…');
    try {
      const res = await fetch(trimmed, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'save', token: syncToken.trim(), data: collectExport() }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        updatedAt?: string;
        doneCount?: number;
        reviewCount?: number;
        topperCount?: number;
        mockCount?: number;
      };
      if (!res.ok || j.ok === false) throw new Error(j.error || `HTTP ${res.status}`);
      recordLastSync(j.updatedAt);
      const summary =
        typeof j.doneCount === 'number' || typeof j.reviewCount === 'number'
          ? ` (${j.doneCount || 0} done, ${j.reviewCount || 0} review, ${j.mockCount || 0} sessions)`
          : typeof j.topperCount === 'number'
            ? ` (${j.topperCount} marked, ${j.mockCount || 0} sessions)`
            : '';
      setStatus(`Synced to Google Sheet${summary}.`);
      onToast('Progress pushed to Google Sheet.');
    } catch (err) {
      setStatus(`Push failed: ${err instanceof Error ? err.message : String(err)}`, true);
    } finally {
      setBusy(false);
    }
  };

  const handlePull = async () => {
    const trimmed = validateSyncUrl();
    if (!trimmed) return;
    setBusy(true);
    setStatus('Pulling progress…');
    try {
      const res = await fetch(trimmed, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'load', token: syncToken.trim() }),
      });
      const j = (await res.json()) as {
        ok?: boolean;
        error?: string;
        updatedAt?: string;
        data?: Record<string, unknown>;
        progress?: Record<string, unknown>;
      };
      if (!res.ok || j.ok === false) throw new Error(j.error || `HTTP ${res.status}`);
      const payload = (j.data || j.progress || {}) as Record<string, unknown>;
      if (!Object.keys(payload).length) {
        setStatus('Connected, but no saved progress was found in this sheet yet.');
        return;
      }
      applyImportedPayload(payload);
      recordLastSync(j.updatedAt);
      setStatus('Progress pulled and merged.');
      onToast('Progress synced from Google Sheet.');
    } catch (err) {
      setStatus(`Pull failed: ${err instanceof Error ? err.message : String(err)}`, true);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCodeGs = async () => {
    setCopyBusy(true);
    try {
      const res = await fetch('/api/code.gs');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      onToast('Copied Code.gs to clipboard.');
      setStatus('Code.gs copied. Paste it into Extensions -> Apps Script in your Google Sheet.');
    } catch (err) {
      setStatus(`Could not copy Code.gs: ${err instanceof Error ? err.message : String(err)}`, true);
    } finally {
      setCopyBusy(false);
    }
  };

  const handleCopyProxyWorker = async () => {
    setCopyBusy(true);
    try {
      const res = await fetch('/api/pdf-proxy-worker.js');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      onToast('Copied pdf-proxy-worker.js to clipboard.');
      setStatus('Worker code copied. In Cloudflare: Start with Hello World! -> Deploy -> Edit code -> paste -> Deploy.');
    } catch (err) {
      setStatus(`Could not copy worker code: ${err instanceof Error ? err.message : String(err)}`, true);
    } finally {
      setCopyBusy(false);
    }
  };

  const trackedCount =
    Object.keys(progress).length + studyQueue.length + mockHistory.length + selectedTopicIds.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(14, 17, 22, 0.62)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border shadow-2xl"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
      >
        <div
          className="flex items-start justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <h2 id="sync-modal-title" className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              Progress Save &amp; Sync
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              Saves automatically in this browser ({trackedCount} items tracked). Back up as JSON or sync across devices via Google Sheets.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sync modal"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              JSON Backup
            </h3>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
              Includes marked topper questions, GS Bank progress, study queue, syllabus selections, mock sessions, Prelims, and Sociology progress.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {onOpenDashboard && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDashboard();
                  }}
                  className="cursor-pointer rounded-md border px-3.5 py-2 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                  }}
                >
                  Open Progress Dashboard
                </button>
              )}
              <button
                type="button"
                onClick={handleExport}
                className="cursor-pointer rounded-md border px-3.5 py-2 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                Export JSON
              </button>
              <label
                className="cursor-pointer rounded-md border px-3.5 py-2 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                Import JSON
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    void handleImportFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          <hr style={{ borderColor: 'var(--border-hairline)' }} />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Google Sheets Sync (Apps Script)
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={copyBusy}
                  onClick={() => void handleCopyCodeGs()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  Copy Code.gs
                </button>
                <button
                  type="button"
                  onClick={() => void downloadApiFile('/api/code.gs', 'Code.gs', 'text/plain', onToast)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  Code.gs
                </button>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Open a Google Sheet → Extensions → Apps Script → paste <strong>Code.gs</strong> → Deploy as Web app (Execute as Me, Access: Anyone). Optionally set <strong>SYNC_TOKEN</strong> in Project Settings → Script Properties.
            </p>

            <div>
              <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Web App URL (/exec)
              </label>
              <input
                type="url"
                value={syncUrl}
                onChange={(e) => setSyncUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/…/exec"
                className="w-full rounded-md border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Optional Sync Token (SYNC_TOKEN)
              </label>
              <input
                type="password"
                value={syncToken}
                onChange={(e) => setSyncToken(e.target.value)}
                placeholder="Matches Script Property SYNC_TOKEN"
                className="w-full rounded-md border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePush()}
                className="cursor-pointer rounded-md px-3.5 py-2 text-xs font-medium disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                Push Progress
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePull()}
                className="cursor-pointer rounded-md border px-3.5 py-2 text-xs font-medium disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                Pull from Sheet
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleTest()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 py-2 text-xs font-medium disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }}
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Test
              </button>
            </div>

            {lastSyncAt && (
              <p className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Last synced: {new Date(lastSyncAt).toLocaleString()}
              </p>
            )}
          </div>

          <hr style={{ borderColor: 'var(--border-hairline)' }} />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Exact-Page PDF Proxy (Optional)
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={copyBusy}
                  onClick={() => void handleCopyProxyWorker()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  Copy Worker
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void downloadApiFile('/api/pdf-proxy-worker.js', 'pdf-proxy-worker.js', 'javascript', onToast)
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  pdf-proxy-worker.js
                </button>
              </div>
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              For static GitHub Pages: in Cloudflare go to <strong>Workers &amp; Pages → Create → Start with Hello World! → Deploy → Edit code</strong>, paste <strong>pdf-proxy-worker.js</strong> (do not upload it as a static file), click <strong>Deploy</strong>, then paste your Worker URL below.
            </p>
            <input
              type="url"
              value={proxyUrl}
              onChange={(e) => setProxyUrl(e.target.value)}
              placeholder="https://your-worker.your-sub.workers.dev"
              className="w-full rounded-md border px-3 py-2 text-sm"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const res = saveConfiguredPdfProxyUrl(proxyUrl);
                  if (!res.ok) {
                    setStatus(res.error || 'Invalid proxy URL.', true);
                    return;
                  }
                  setProxyUrl(res.normalized);
                  setStatus(
                    res.normalized
                      ? 'Exact-page PDF proxy URL saved in this browser.'
                      : 'Exact-page PDF proxy URL cleared.',
                  );
                  onToast(res.normalized ? 'PDF proxy URL saved.' : 'PDF proxy URL cleared.');
                }}
                className="cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--accent)',
                  color: 'var(--accent)',
                }}
              >
                Save Proxy URL
              </button>
              {proxyUrl && (
                <button
                  type="button"
                  onClick={() => {
                    saveConfiguredPdfProxyUrl('');
                    setProxyUrl('');
                    setStatus('Exact-page PDF proxy URL cleared.');
                    onToast('PDF proxy URL cleared.');
                  }}
                  className="cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {feedback && (
            <p
              className="text-xs font-medium"
              style={{ color: feedbackError ? 'var(--review)' : 'var(--accent)' }}
              aria-live="polite"
            >
              {feedback}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
