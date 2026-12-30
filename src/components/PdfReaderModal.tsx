import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Link2Off,
  List,
  Loader2,
  Minus,
  Plus,
  Search,
  Settings2,
  X,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { BookletQuestion, PreviewTarget, ProgressStatus } from '../types';
import {
  buildProxiedPdfUrl,
  buildSearchPhrase,
  getConfiguredPdfProxyUrl,
  getDriveDirectDownloadUrl,
  getGoogleDocsViewerUrl,
} from '../utils/pdfProxy';

import { isQuestionProgressKey } from '../utils/progressMeta';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface PdfReaderModalProps {
  target: PreviewTarget | null;
  status: ProgressStatus | '';
  isPdfBroken?: boolean;
  onSetStatus: (key: string, next: ProgressStatus) => void;
  onToggleBrokenPdf?: (key: string, url: string) => void;
  onClose: () => void;
  onOpenSync?: () => void;
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function withPageFragment(rawUrl: string, page: number): string {
  if (!rawUrl) return '#';
  const base = rawUrl.split('#')[0];
  return page > 0 ? `${base}#page=${page}` : base;
}

function getDrivePreviewUrl(rawUrl: string, page: number): string | null {
  const m =
    rawUrl.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
    rawUrl.match(/drive\.google\.com\/open\?id=([^&#]+)/i);
  if (!m) return null;
  return `https://drive.google.com/file/d/${encodeURIComponent(m[1])}/preview${page > 0 ? `#page=${page}` : ''}`;
}

function getArchiveSearchUrl(query: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(`${query.trim()} UPSC topper copy pdf`)}`;
}

function getHostnameLabel(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '');
  } catch {
    return 'document host';
  }
}

export function PdfReaderModal({
  target,
  status,
  isPdfBroken = false,
  onSetStatus,
  onToggleBrokenPdf,
  onClose,
  onOpenSync,
}: PdfReaderModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const loadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);

  const [viewMode, setViewMode] = useState<'pdfjs' | 'drive' | 'inline-frame' | 'static-options' | 'fallback'>('pdfjs');
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [loadingSub, setLoadingSub] = useState('');
  const [loadingPct, setLoadingPct] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedNote, setCopiedNote] = useState('');
  const [proxyActive, setProxyActive] = useState(false);

  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [scale, setScale] = useState(1.25);

  const [bookletQs, setBookletQs] = useState<BookletQuestion[]>([]);
  const [resolvedUrl, setResolvedUrl] = useState<string>('');
  const [showSidebar, setShowSidebar] = useState(true);
  const [renderingPage, setRenderingPage] = useState(false);

  const copyText = useCallback(async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNote(label);
      window.setTimeout(() => setCopiedNote((cur) => (cur === label ? '' : cur)), 2000);
    } catch {
      setCopiedNote('Copy unavailable');
      window.setTimeout(() => setCopiedNote(''), 2000);
    }
  }, []);

  const renderPage = useCallback(async (pageNum: number, zoom: number) => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas) return;

    const clamped = Math.max(1, Math.min(doc.numPages, Math.floor(pageNum) || 1));
    setCurrentPage(clamped);
    setPageInput(String(clamped));
    setRenderingPage(true);

    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel();
      } catch {
        // ignore cancel
      }
    }

    try {
      const page = await doc.getPage(clamped);
      const viewport = page.getViewport({ scale: zoom });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const task = page.render({ canvas, canvasContext: ctx, viewport });
      renderTaskRef.current = task;
      await task.promise;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name !== 'RenderingCancelledException') {
        setErrorMsg('Could not render this PDF page.');
      }
    } finally {
      setRenderingPage(false);
    }
  }, []);

  // Load booklet questions index (for the clickable sidebar)
  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    setBookletQs([]);
    setResolvedUrl('');
    fetch(`/api/booklet?url=${encodeURIComponent(target.url)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          if (Array.isArray(data.questions)) setBookletQs(data.questions);
          if (typeof data.resolvedUrl === 'string' && data.resolvedUrl) setResolvedUrl(data.resolvedUrl);
        }
      })
      .catch(() => {
        // optional enhancement
      });
    return () => {
      cancelled = true;
    };
  }, [target]);

  // Load PDF document via our Range-supporting proxy (or optional Cloudflare Worker in static mode)
  useEffect(() => {
    if (!target) return;
    let cancelled = false;

    const cleanup = () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
      if (loadingTaskRef.current) {
        try {
          void loadingTaskRef.current.destroy();
        } catch {
          // ignore
        }
        loadingTaskRef.current = null;
      }
      if (pdfDocRef.current) {
        try {
          void pdfDocRef.current.cleanup();
        } catch {
          // ignore
        }
        pdfDocRef.current = null;
      }
    };

    cleanup();
    const initialPage = Math.max(1, target.page || 1);
    setCurrentPage(initialPage);
    setPageInput(String(initialPage));
    setNumPages(0);
    setErrorMsg('');
    setCopiedNote('');

    if (target.isLegacyVision) {
      setViewMode('fallback');
      setLoading(false);
      setProxyActive(false);
      setErrorMsg(
        'VisionIAS currently marks this answer booklet as unavailable for public download (HTTP 403). Use the search button below to look for an archived copy.',
      );
      return cleanup;
    }

    const isStaticMode = import.meta.env.VITE_STATIC_MODE === 'true';
    const staticProxyUrl = isStaticMode ? getConfiguredPdfProxyUrl() : '';
    setProxyActive(Boolean(staticProxyUrl));

    if (isStaticMode && !staticProxyUrl) {
      setLoading(false);
      if (target.isDrive) {
        setViewMode('drive');
        setErrorMsg('');
      } else {
        setViewMode('static-options');
        setErrorMsg('');
      }
      return cleanup;
    }

    setViewMode('pdfjs');
    setLoading(true);
    setLoadingMsg(`Opening exact answer page ${initialPage}…`);
    setLoadingSub(
      staticProxyUrl ? 'Streaming through your PDF proxy…' : 'Connecting through PDF proxy…',
    );
    setLoadingPct(null);

    const pdfSourceUrl = isStaticMode
      ? buildProxiedPdfUrl(target.url, staticProxyUrl)
      : `/api/pdf?url=${encodeURIComponent(target.url)}`;
    const loadingTask = pdfjsLib.getDocument({
      url: pdfSourceUrl,
      rangeChunkSize: 65536,
      disableAutoFetch: true,
      disableStream: false,
    });
    loadingTaskRef.current = loadingTask;

    loadingTask.onProgress = (p: { loaded: number; total: number }) => {
      if (cancelled) return;
      if (p.total > 0) {
        const pct = Math.min(100, Math.round((p.loaded / p.total) * 100));
        setLoadingPct(pct);
        setLoadingMsg(`Fetching PDF to open page ${initialPage}…`);
        setLoadingSub(`${formatMb(p.loaded)} / ${formatMb(p.total)} (${pct}%)`);
      } else {
        setLoadingPct(null);
        setLoadingSub(`${formatMb(p.loaded)} loaded…`);
      }
    };

    loadingTask.promise
      .then(async (doc) => {
        if (cancelled) {
          void doc.cleanup();
          return;
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        const safePage = Math.max(1, Math.min(doc.numPages, initialPage));

        // Fit page width to available viewer stage nicely
        let fitScale = 1.2;
        try {
          const first = await doc.getPage(safePage);
          const natural = first.getViewport({ scale: 1 });
          const avail = (stageRef.current?.clientWidth || 760) - 40;
          if (avail > 200 && natural.width > 0) {
            fitScale = Math.max(0.75, Math.min(1.6, avail / natural.width));
          }
        } catch {
          // keep default
        }

        if (cancelled) return;
        setScale(fitScale);
        setLoadingMsg(`Rendering page ${safePage} of ${doc.numPages}…`);
        setLoadingPct(100);
        await renderPage(safePage, fitScale);
        if (!cancelled) setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        const msg = err instanceof Error ? err.message : String(err);
        const statusCode =
          typeof err === 'object' && err !== null && 'status' in err
            ? Number((err as { status?: unknown }).status)
            : 0;
        const isNotFound = statusCode === 404 || /\(404\)|upstream_404|not found/i.test(msg);
        const isForbidden = statusCode === 403 || /\(403\)|upstream_403/i.test(msg);
        const isNotPdf = statusCode === 422 || /\(422\)|not_pdf/i.test(msg);

        if (isNotFound) {
          setViewMode('fallback');
          setErrorMsg(
            target.isDrive
              ? 'This Google Drive file was deleted or is no longer shared by its owner (HTTP 404). Try "Find Archived Copy" or check the Optionals tab for an alternate copy.'
              : 'This PDF file no longer exists on the publisher website (HTTP 404). Use "Find Archived Copy" to search for a mirror.',
          );
        } else if (isForbidden) {
          setViewMode('fallback');
          setErrorMsg(
            target.isDrive
              ? 'This Google Drive file requires permission or sign-in (HTTP 403). Use "Open Original" to request access or check for an archived copy.'
              : 'The document host blocks public download for this booklet (HTTP 403). Use "Find Archived Copy" to look for an alternate copy.',
          );
        } else if (isNotPdf) {
          setViewMode('fallback');
          setErrorMsg(
            `This link opens a web page instead of a direct PDF file. Click "Open Original p.${initialPage}" to view it in a new tab.`,
          );
        } else if (target.isDrive) {
          setViewMode('drive');
          setErrorMsg(
            `Direct page-level streaming was unavailable (${msg}). Use the page helpers above the preview or scroll to page ${initialPage}.`,
          );
        } else if (isStaticMode) {
          setViewMode('static-options');
          setErrorMsg(`Your PDF proxy could not reach this file (${msg}).`);
        } else {
          setViewMode('fallback');
          setErrorMsg(
            `Could not stream this PDF directly (${msg}). Use "Open Original p.${initialPage}" to open the answer booklet in a new tab.`,
          );
        }
      });

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [target, renderPage]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      const activeTag = document.activeElement?.tagName;
      if (viewMode === 'pdfjs' && numPages > 0 && activeTag !== 'INPUT') {
        if (e.key === 'ArrowLeft' && currentPage > 1) {
          void renderPage(currentPage - 1, scale);
        } else if (e.key === 'ArrowRight' && currentPage < numPages) {
          void renderPage(currentPage + 1, scale);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, viewMode, numPages, currentPage, scale, renderPage, onClose]);

  if (!target) return null;

  const effectiveUrl = resolvedUrl || target.url;
  const activePage = currentPage || target.page || 1;
  const directUrl = withPageFragment(effectiveUrl, activePage);
  const drivePreview = getDrivePreviewUrl(effectiveUrl, activePage);
  const driveDownloadUrl = getDriveDirectDownloadUrl(effectiveUrl);
  const docsViewerUrl = getGoogleDocsViewerUrl(effectiveUrl);
  const activeBookletQ = bookletQs.find((q) => q.page === activePage);
  const searchPhrase = buildSearchPhrase(activeBookletQ?.text || target.subtitle || target.title);
  const hostLabel = getHostnameLabel(effectiveUrl);
  const isStaticMode = import.meta.env.VITE_STATIC_MODE === 'true';

  const handleJump = (nextPage: number) => {
    if (viewMode === 'pdfjs' && pdfDocRef.current) {
      void renderPage(nextPage, scale);
      if (stageRef.current) stageRef.current.scrollTo({ top: 0 });
    } else {
      setCurrentPage(nextPage);
      setPageInput(String(nextPage));
    }
  };

  const handleZoom = (delta: number) => {
    const next = Math.max(0.65, Math.min(2.6, Number((scale + delta).toFixed(2))));
    setScale(next);
    if (viewMode === 'pdfjs' && pdfDocRef.current) {
      void renderPage(currentPage, next);
    }
  };

  const handleFitWidth = async () => {
    const doc = pdfDocRef.current;
    if (!doc || !stageRef.current) return;
    try {
      const pg = await doc.getPage(currentPage);
      const nat = pg.getViewport({ scale: 1 });
      const avail = stageRef.current.clientWidth - 40;
      const fit = Math.max(0.65, Math.min(2.2, avail / nat.width));
      setScale(fit);
      void renderPage(currentPage, fit);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      style={{ backgroundColor: 'rgba(14, 17, 22, 0.68)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-reader-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex h-[94dvh] w-full max-w-[1320px] flex-col overflow-hidden rounded-xl border shadow-2xl"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
      >
        {/* Header */}
        <div
          className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="min-w-0 flex-1">
            <h2
              id="pdf-reader-title"
              className="truncate text-base font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              {target.title}
            </h2>
            <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--text-muted)' }}>
              {target.subtitle}
              {target.page > 0 ? ` · Target answer page ${target.page}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSetStatus(target.key, 'done')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors"
              style={
                status === 'done'
                  ? { backgroundColor: 'var(--done-soft)', borderColor: 'var(--done-border)', color: 'var(--done)' }
                  : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }
              }
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              {status === 'done' ? 'Done' : 'Mark Done'}
            </button>
            <button
              type="button"
              onClick={() => onSetStatus(target.key, 'review')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors"
              style={
                status === 'review'
                  ? { backgroundColor: 'var(--review-soft)', borderColor: 'var(--review-border)', color: 'var(--review)' }
                  : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }
              }
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              {status === 'review' ? 'In Review' : 'Review'}
            </button>
            {isQuestionProgressKey(target.key) && (
              <button
                type="button"
                title="Topper did not attempt this specific question"
                onClick={() => onSetStatus(target.key, 'na')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors"
                style={
                  status === 'na'
                    ? { backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }
                    : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }
                }
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                {status === 'na' ? 'Question N/A' : 'N/A'}
              </button>
            )}
            {onToggleBrokenPdf && target.url && (
              <button
                type="button"
                title="Mark entire PDF link as not working across all questions"
                onClick={() => onToggleBrokenPdf(target.key, target.url)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors"
                style={
                  isPdfBroken
                    ? { backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }
                    : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }
                }
              >
                <Link2Off className="h-3.5 w-3.5" aria-hidden="true" />
                {isPdfBroken ? 'PDF Broken' : 'Broken PDF'}
              </button>
            )}
            <a
              href={directUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Open Tab p.{activePage}
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reader"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border transition-colors"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {isPdfBroken && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-1.5 text-xs"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Link2Off className="h-3.5 w-3.5" aria-hidden="true" />
              This entire PDF link is marked as not working across all questions.
            </span>
            {onToggleBrokenPdf && (
              <button
                type="button"
                onClick={() => onToggleBrokenPdf(target.key, target.url)}
                className="cursor-pointer font-medium underline"
                style={{ color: 'var(--text-primary)' }}
              >
                Clear mark
              </button>
            )}
          </div>
        )}

        {/* Viewer Toolbar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
          style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            {viewMode === 'pdfjs' && numPages > 0 ? (
              <>
                <button
                  type="button"
                  disabled={currentPage <= 1 || renderingPage}
                  onClick={() => handleJump(currentPage - 1)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border px-2.5 py-1 font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Prev
                </button>
                <form
                  className="flex items-center gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleJump(Number(pageInput) || 1);
                  }}
                >
                  <span style={{ color: 'var(--text-muted)' }}>Page</span>
                  <input
                    type="number"
                    min={1}
                    max={numPages}
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    aria-label="Jump to page"
                    className="font-mono-num w-14 rounded border px-1.5 py-1 text-center text-xs"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <span className="font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    of {numPages}
                  </span>
                </form>
                <button
                  type="button"
                  disabled={currentPage >= numPages || renderingPage}
                  onClick={() => handleJump(currentPage + 1)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border px-2.5 py-1 font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                {target.page > 0 && currentPage !== target.page && (
                  <button
                    type="button"
                    onClick={() => handleJump(target.page)}
                    className="cursor-pointer rounded border px-2.5 py-1 font-medium whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent)',
                      color: 'var(--accent)',
                    }}
                  >
                    Back to p.{target.page}
                  </button>
                )}
              </>
            ) : (
              <span className="font-mono-num font-medium" style={{ color: 'var(--text-secondary)' }}>
                {viewMode === 'drive'
                  ? `Google Drive · Target answer: Page ${activePage}`
                  : viewMode === 'inline-frame'
                    ? `Inline PDF Frame · Page ${activePage}`
                    : target.isLegacyVision
                      ? 'Unavailable on VisionIAS (HTTP 403)'
                      : `Target answer: Page ${activePage} · ${hostLabel}`}
              </span>
            )}
            {copiedNote && (
              <span
                className="rounded px-2 py-0.5 text-[11px] font-medium"
                style={{ backgroundColor: 'var(--done-soft)', color: 'var(--done)' }}
                aria-live="polite"
              >
                {copiedNote}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {viewMode === 'pdfjs' && numPages > 0 && (
              <>
                <button
                  type="button"
                  aria-label="Zoom out"
                  onClick={() => handleZoom(-0.2)}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="font-mono-num w-11 text-center">{Math.round(scale * 100)}%</span>
                <button
                  type="button"
                  aria-label="Zoom in"
                  onClick={() => handleZoom(0.2)}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleFitWidth()}
                  className="cursor-pointer rounded border px-2.5 py-1 font-medium whitespace-nowrap"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  Fit Width
                </button>
              </>
            )}
            {viewMode === 'inline-frame' && (
              <button
                type="button"
                onClick={() => setViewMode('static-options')}
                className="cursor-pointer rounded border px-2.5 py-1 font-medium whitespace-nowrap"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                Back to Options
              </button>
            )}
            {drivePreview && (!isStaticMode || proxyActive) && (
              <button
                type="button"
                onClick={() => setViewMode(viewMode === 'drive' ? 'pdfjs' : 'drive')}
                className="cursor-pointer rounded border px-2.5 py-1 font-medium whitespace-nowrap"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                {viewMode === 'drive' ? 'Exact Page Mode' : 'Drive Preview'}
              </button>
            )}
            {bookletQs.length > 0 && (
              <button
                type="button"
                onClick={() => setShowSidebar((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1 rounded border px-2.5 py-1 font-medium whitespace-nowrap"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                {showSidebar ? 'Hide Index' : `Index (${bookletQs.length})`}
              </button>
            )}
          </div>
        </div>

        {/* Two-zone Reader Body */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <div
            ref={stageRef}
            className="relative flex min-w-0 flex-1 flex-col overflow-auto"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          >
            {loading && (
              <div
                className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 p-6"
                style={{ backgroundColor: 'var(--bg-canvas)' }}
              >
                <Loader2 className="h-6 w-6 animate-spin" style={{ color: 'var(--accent)' }} aria-hidden="true" />
                <div className="w-full max-w-sm text-center">
                  <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {loadingMsg}
                  </div>
                  <div
                    className="mt-3 h-2 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${loadingPct === null ? 'animate-indeterminate' : ''}`}
                      style={{
                        backgroundColor: 'var(--accent)',
                        width: loadingPct !== null ? `${Math.max(5, Math.min(100, loadingPct))}%` : undefined,
                      }}
                    />
                  </div>
                  <div className="font-mono-num mt-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                    {loadingSub}
                  </div>
                </div>
              </div>
            )}

            {viewMode === 'pdfjs' && (
              <div className="flex flex-1 justify-center p-4 sm:p-6">
                <canvas
                  ref={canvasRef}
                  className="max-w-full rounded bg-white shadow-lg"
                  aria-label={`PDF page ${currentPage} of ${numPages}`}
                />
              </div>
            )}

            {viewMode === 'drive' && drivePreview && (
              <div className="flex min-h-0 flex-1 flex-col">
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span className="leading-snug">
                    {errorMsg ||
                      `Google Drive ignores #page=${activePage} inside embeds. Scroll to page ${activePage} or use the quick jump helpers:`}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void copyText(String(activePage), `Copied page ${activePage}`)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                    >
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy p.{activePage}
                    </button>
                    {searchPhrase && (
                      <button
                        type="button"
                        onClick={() => void copyText(searchPhrase, 'Copied phrase for Find')}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                      >
                        <Search className="h-3 w-3" aria-hidden="true" />
                        Copy Phrase
                      </button>
                    )}
                    {driveDownloadUrl && (
                      <a
                        href={driveDownloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        Download PDF
                      </a>
                    )}
                    {isStaticMode && onOpenSync && (
                      <button
                        type="button"
                        onClick={onOpenSync}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
                      >
                        <Settings2 className="h-3 w-3" aria-hidden="true" />
                        Exact-Page Proxy
                      </button>
                    )}
                  </div>
                </div>
                <iframe
                  title={target.title}
                  src={drivePreview}
                  className="min-h-0 w-full flex-1 border-0"
                  sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                />
              </div>
            )}

            {viewMode === 'inline-frame' && (
              <iframe
                key={directUrl}
                title={target.title}
                src={directUrl}
                className="min-h-0 w-full flex-1 border-0 bg-white"
              />
            )}

            {viewMode === 'static-options' && (
              <div className="flex flex-1 items-center justify-center p-5 sm:p-8">
                <div
                  className="w-full max-w-xl rounded-xl border p-6 shadow-sm"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      <FileText className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Answer Booklet — Page {activePage}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {errorMsg
                          ? errorMsg
                          : `${hostLabel} does not allow static websites to stream PDF bytes directly inside the page. Use one of the options below to jump straight to page ${activePage}.`}
                      </p>
                    </div>
                  </div>

                  {searchPhrase && (
                    <div
                      className="mt-4 rounded-lg border px-3.5 py-2.5 text-xs"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    >
                      <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                        Quick Find-in-page phrase
                      </div>
                      <div className="mt-0.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                        “{searchPhrase}”
                      </div>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap gap-2.5">
                    <a
                      href={directUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-medium whitespace-nowrap transition-opacity hover:opacity-90"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Open PDF at p.{activePage}
                    </a>
                    <a
                      href={docsViewerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      Google Docs Viewer
                    </a>
                    <button
                      type="button"
                      onClick={() => setViewMode('inline-frame')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      Try Inline Frame
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void copyText(String(activePage), `Copied page ${activePage}`)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy Page #{activePage}
                    </button>
                    {searchPhrase && (
                      <button
                        type="button"
                        onClick={() => void copyText(searchPhrase, 'Copied phrase for Find')}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <Search className="h-3 w-3" aria-hidden="true" />
                        Copy Question Phrase
                      </button>
                    )}
                    <a
                      href={getArchiveSearchUrl(target.title || target.subtitle)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <Search className="h-3 w-3" aria-hidden="true" />
                      Find Archived Copy
                    </a>
                  </div>

                  <div
                    className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-[11px]"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                  >
                    <span className="max-w-sm leading-relaxed">
                      Want inline exact-page streaming on GitHub Pages? Add a free Cloudflare Worker PDF proxy URL in Save &amp; Sync.
                    </span>
                    {onOpenSync && (
                      <button
                        type="button"
                        onClick={onOpenSync}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1.5 font-medium whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent)',
                        }}
                      >
                        <Settings2 className="h-3 w-3" aria-hidden="true" />
                        Configure Proxy
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {viewMode === 'fallback' && (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
                <AlertCircle className="h-8 w-8" style={{ color: 'var(--review)' }} aria-hidden="true" />
                <p className="max-w-lg text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {errorMsg}
                </p>
                <div className="flex flex-wrap justify-center gap-2.5">
                  {!target.isLegacyVision && (
                    <a
                      href={directUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      Open Original p.{activePage}
                    </a>
                  )}
                  <a
                    href={getArchiveSearchUrl(target.title || target.subtitle)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border px-4 py-2 text-sm font-medium whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    Find Archived Copy
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Right Sidebar: Booklet Question Jump List (overlay on small screens, docked on lg+) */}
          {showSidebar && bookletQs.length > 0 && (
            <aside
              className="absolute inset-y-0 right-0 z-20 flex w-72 max-w-[85vw] shrink-0 flex-col border-l shadow-xl lg:static lg:w-80 lg:max-w-none lg:shadow-none"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div
                className="flex items-center justify-between border-b px-4 py-2.5 text-xs font-semibold"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                <span>Questions in this booklet ({bookletQs.length})</span>
                <button
                  type="button"
                  onClick={() => setShowSidebar(false)}
                  aria-label="Close question index"
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded lg:hidden"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                {bookletQs.map((q, idx) => {
                  const isActive = q.page === activePage;
                  return (
                    <button
                      key={`${q.page}-${idx}`}
                      type="button"
                      onClick={() => handleJump(q.page)}
                      className="flex w-full cursor-pointer items-start gap-2.5 border-b px-4 py-3 text-left text-xs transition-colors hover:opacity-90"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
                      }}
                    >
                      <span
                        className="font-mono-num shrink-0 font-medium"
                        style={{ color: isActive ? 'var(--accent)' : 'var(--text-muted)' }}
                      >
                        p.{q.page}
                      </span>
                      <span
                        className="line-clamp-3 leading-relaxed"
                        style={{
                          color: isActive ? 'var(--accent)' : 'var(--text-primary)',
                          fontWeight: isActive ? 600 : 400,
                        }}
                      >
                        {q.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
