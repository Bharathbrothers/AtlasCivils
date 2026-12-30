import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Link2Off,
  Loader2,
  Menu,
  Moon,
  Plus,
  Search,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { DiagnosticsView } from './components/DiagnosticsView';
import { EssayView } from './components/EssayView';
import { GsBankView } from './components/GsBankView';
import { LandingView } from './components/LandingView';
import { LoadingPanel } from './components/LoadingPanel';
import { MockRunner, type ActiveMockConfig } from './components/MockRunner';
import { MockStudioView } from './components/MockStudioView';
import { OptionalsView } from './components/OptionalsView';
import { PdfReaderModal } from './components/PdfReaderModal';
import { PrelimsView } from './components/PrelimsView';
import { ProgressDashboardView } from './components/ProgressDashboardView';
import { SociologyView } from './components/SociologyView';
import { SyncModal, type RestoredSyncBundle } from './components/SyncModal';
import {
  buildProgressPayload,
  buildSyncDigest,
  isValidAppsScriptUrl,
  pushProgressToSheet,
  readSyncConfig,
  readSyncDirty,
  saveSyncDirty,
} from './utils/sheetSync';
import type {
  AppView,
  ArchiveMeta,
  LoadStatusResponse,
  MockSessionRecord,
  PracticeQuestion,
  PreviewTarget,
  ProgressMap,
  ProgressStatus,
  SearchResponse,
  StudyMode,
  StudyPace,
  ToppersTab,
} from './types';
import {
  estimateSetBreakdown,
  formatDuration,
  loadMockHistory,
  loadSelectedTopicIds,
  loadStudyQueue,
  saveMockHistory,
  saveSelectedTopicIds,
  saveStudyQueue,
} from './utils/studyTime';
import { downloadApiFile } from './utils/download';
import {
  PROGRESS_META_KEY,
  getBrokenPdfKey,
  isQuestionProgressKey,
  loadProgressMeta,
  mergeProgressMeta,
  prettifyUrlFilename,
  saveProgressMeta,
  type ProgressItemMeta,
  type ProgressMetaMap,
} from './utils/progressMeta';

const TOPPERS_KEY = 'upsc-toppers-progress';
const GS_KEY = 'upsc-progress';
const THEME_KEY = 'mainsprep-theme';
const PAGE_SIZE = 40;

function readProgress(): ProgressMap {
  try {
    const raw = localStorage.getItem(TOPPERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ProgressMap) : {};
  } catch {
    return {};
  }
}

function writeProgress(map: ProgressMap) {
  try {
    localStorage.setItem(TOPPERS_KEY, JSON.stringify(map));
  } catch {
    // ignore quota error
  }
}

const MENU_ITEMS: Array<{ view: AppView; label: string; subtitle: string; devOnly?: boolean }> = [
  { view: 'home', label: 'Home', subtitle: 'Overview & daily plan' },
  { view: 'progress', label: 'Progress Dashboard', subtitle: 'Completion status & sync log' },
  { view: 'studio', label: 'Mock & Brainstorm', subtitle: 'Time estimator & timed sets' },
  { view: 'toppers', label: 'Toppers', subtitle: '117,288 extracted answers' },
  { view: 'gs', label: 'GS Bank', subtitle: '10,279 prompts & PYQs' },
  { view: 'essay', label: 'Essay', subtitle: '306 essays & 96 PYQs' },
  { view: 'optionals', label: 'Optionals', subtitle: '14 subjects, 1,644 copies' },
  { view: 'sociology', label: 'Sociology', subtitle: '5,531 Qs, 415 booklets' },
  { view: 'prelims', label: 'Prelims', subtitle: 'Interactive MCQ practice' },
  { view: 'diagnostics', label: 'Fix Report', subtitle: 'Host status & diagnostics', devOnly: true },
];

const VALID_HASH_VIEWS = new Set<AppView>([
  'home',
  'progress',
  'studio',
  'toppers',
  'gs',
  'essay',
  'optionals',
  'sociology',
  'prelims',
  'diagnostics',
]);

function readViewFromHash(): AppView {
  try {
    const raw = (window.location.hash || '').replace(/^#\/?/, '').split('?')[0].toLowerCase().trim() as AppView;
    if (raw && VALID_HASH_VIEWS.has(raw)) return raw;
  } catch {
    // ignore
  }
  return 'home';
}

export default function App() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [view, setView] = useState<AppView>(() => readViewFromHash());
  const [toppersTab, setToppersTab] = useState<ToppersTab>('compare');
  const [loadStatus, setLoadStatus] = useState<LoadStatusResponse | null>(null);
  const [meta, setMeta] = useState<ArchiveMeta | null>(null);

  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [paper, setPaper] = useState('');
  const [topicId, setTopicId] = useState('');
  const [extra, setExtra] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'done' | 'review' | 'na' | 'broken' | 'pending'>('');
  const [page, setPage] = useState(1);

  const [results, setResults] = useState<SearchResponse | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const [progress, setProgress] = useState<ProgressMap>(() => readProgress());
  const [progressMeta, setProgressMeta] = useState<ProgressMetaMap>(() => loadProgressMeta());
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const [syncOpen, setSyncOpen] = useState(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(() => readSyncConfig().autoSync);
  const [lastSyncAt, setLastSyncAt] = useState<string>(() => readSyncConfig().lastSyncAt);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<number | null>(null);
  const syncInitializedRef = useRef(false);
  const lastPushedDigestRef = useRef('');
  const skipNextAutoSyncRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);
  const syncInFlightRef = useRef(false);
  const pendingAutoSyncRef = useRef(false);
  const syncSnapshotRef = useRef<{
    progress: ProgressMap;
    progressMeta: ProgressMetaMap;
    studyQueue: PracticeQuestion[];
    mockHistory: MockSessionRecord[];
    selectedTopicIds: string[];
  } | null>(null);

  // Study Queue, Time Estimator & Mock Runner state
  const [studyQueue, setStudyQueue] = useState<PracticeQuestion[]>(() => loadStudyQueue());
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>(() => loadSelectedTopicIds());
  const [mockHistory, setMockHistory] = useState<MockSessionRecord[]>(() => loadMockHistory());
  const [activeModes, setActiveModes] = useState<StudyMode[]>(['brainstorm', 'write']);
  const [activePace, setActivePace] = useState<StudyPace>('standard');
  const [activeMock, setActiveMock] = useState<ActiveMockConfig | null>(null);

  const selectedQuestionIds = useMemo(() => new Set(studyQueue.map((q) => q.id)), [studyQueue]);
  const queueTimeSummary = useMemo(
    () => estimateSetBreakdown(studyQueue, activeModes, activePace),
    [studyQueue, activeModes, activePace],
  );

  const exportsEnabled = Boolean(loadStatus?.exportsEnabled);

  useEffect(() => {
    if (loadStatus && !exportsEnabled && view === 'diagnostics') {
      setView('home');
      if (window.location.hash) window.history.replaceState(null, '', '#home');
    }
  }, [loadStatus, exportsEnabled, view]);

  useEffect(() => {
    const onHash = () => setView(readViewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [dark]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2800);
  }, []);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/status');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as LoadStatusResponse;
      setLoadStatus(data);
      if (data.modulesReady?.toppers) {
        const metaRes = await fetch('/api/meta');
        if (metaRes.status === 200) {
          setMeta((await metaRes.json()) as ArchiveMeta);
        }
      }
      return data;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    let timer: number | null = null;
    const poll = async () => {
      if (!active) return;
      const data = await fetchStatus();
      if (!active) return;
      if (!data || (!data.ready && data.phase !== 'error')) {
        timer = window.setTimeout(() => void poll(), 500);
      }
    };
    void poll();
    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [fetchStatus]);

  const handleRetryLoad = async (forceRefresh: boolean) => {
    setMeta(null);
    setResults(null);
    try {
      await fetch('/api/retry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceRefresh }),
      });
    } catch {
      // ignore
    }
    const pollUntilReady = async () => {
      const data = await fetchStatus();
      if (!data || (!data.ready && data.phase !== 'error')) {
        window.setTimeout(() => void pollUntilReady(), 500);
      }
    };
    void pollUntilReady();
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      setQuery(queryInput);
      setPage(1);
    }, 200);
    return () => window.clearTimeout(id);
  }, [queryInput]);

  const {
    doneCount,
    reviewCount,
    naCount,
    brokenCount,
    doneUrls,
    reviewUrls,
    naUrls,
    brokenUrls,
    brokenPdfUrls,
    doneKeys,
    reviewKeys,
    naKeys,
    topperQDone,
    topperQReview,
    topperQNa,
    topperBookletDone,
    topperBookletReview,
  } = useMemo(() => {
    let d = 0;
    let r = 0;
    let n = 0;
    let b = 0;
    let tqD = 0;
    let tqR = 0;
    let tqN = 0;
    let tbD = 0;
    let tbR = 0;
    const dUrls: string[] = [];
    const rUrls: string[] = [];
    const nUrls: string[] = [];
    const bUrlSet = new Set<string>();
    const dKeys: string[] = [];
    const rKeys: string[] = [];
    const nKeys: string[] = [];
    for (const [k, v] of Object.entries(progress)) {
      if (v?.s === 'done') {
        d++;
        if (k.startsWith('copy:')) {
          dUrls.push(k.slice(5));
          tbD++;
        } else if (k.startsWith('ans:')) {
          dKeys.push(k);
          tqD++;
        } else if (k.startsWith('topper:')) {
          tbD++;
        }
      } else if (v?.s === 'review') {
        r++;
        if (k.startsWith('copy:')) {
          rUrls.push(k.slice(5));
          tbR++;
        } else if (k.startsWith('ans:')) {
          rKeys.push(k);
          tqR++;
        } else if (k.startsWith('topper:')) {
          tbR++;
        }
      } else if (v?.s === 'na') {
        n++;
        if (k.startsWith('copy:')) {
          nUrls.push(k.slice(5));
        } else if (k.startsWith('ans:')) {
          nKeys.push(k);
          tqN++;
        }
      } else if (v?.s === 'broken') {
        b++;
        if (k.startsWith('copy:')) bUrlSet.add(k.slice(5));
        else if (k.startsWith('opt:')) bUrlSet.add(k.slice(4));
        else if (k.startsWith('soc:')) bUrlSet.add(k.slice(4));
        else if (k.startsWith('link:')) bUrlSet.add(k.slice(5));
      }
    }
    return {
      doneCount: d,
      reviewCount: r,
      naCount: n,
      brokenCount: b,
      doneUrls: dUrls,
      reviewUrls: rUrls,
      naUrls: nUrls,
      brokenUrls: Array.from(bUrlSet),
      brokenPdfUrls: bUrlSet,
      doneKeys: dKeys,
      reviewKeys: rKeys,
      naKeys: nKeys,
      topperQDone: tqD,
      topperQReview: tqR,
      topperQNa: tqN,
      topperBookletDone: tbD,
      topperBookletReview: tbR,
    };
  }, [progress]);

  const filteredSyllabusNodes = useMemo(() => {
    if (!meta) return [];
    return paper ? meta.syllabusNodes.filter((n) => n.paper === paper) : meta.syllabusNodes;
  }, [meta, paper]);

  useEffect(() => {
    if (!meta || view !== 'toppers') return;
    let cancelled = false;
    const ctrl = new AbortController();
    setSearching(true);
    setSearchError('');

    fetch('/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        mode: toppersTab,
        q: query,
        paper,
        topicId,
        extra,
        status: statusFilter,
        page,
        limit: PAGE_SIZE,
        doneUrls: statusFilter ? doneUrls : [],
        reviewUrls: statusFilter ? reviewUrls : [],
        naUrls: statusFilter ? naUrls : [],
        brokenUrls: statusFilter ? brokenUrls : [],
        doneKeys: statusFilter ? doneKeys : [],
        reviewKeys: statusFilter ? reviewKeys : [],
        naKeys: statusFilter ? naKeys : [],
      }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as SearchResponse;
      })
      .then((data) => {
        if (!cancelled) {
          setResults(data);
          setSearching(false);
        }
      })
      .catch((err) => {
        if (!cancelled && (err as Error).name !== 'AbortError') {
          setSearchError('Could not update results. Please try again.');
          setSearching(false);
        }
      });

    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, [meta, view, toppersTab, query, paper, topicId, extra, statusFilter, page, doneUrls, reviewUrls, naUrls, brokenUrls, doneKeys, reviewKeys, naKeys]);

  const getStatus = (key: string): ProgressStatus | '' => {
    const entry = progress[key];
    return entry && (entry.s === 'done' || entry.s === 'review' || entry.s === 'na' || entry.s === 'broken')
      ? entry.s
      : '';
  };

  const recordProgressMeta = useCallback((key: string, info?: ProgressItemMeta) => {
    if (!info || !info.title) return;
    setProgressMeta((prev) => {
      const next = {
        ...prev,
        [key]: { ...info, updatedAt: new Date().toISOString() },
      };
      saveProgressMeta(next);
      return next;
    });
  }, []);

  const handleSetStatus = (key: string, next: ProgressStatus, info?: ProgressItemMeta) => {
    setProgress((prev) => {
      const copy = { ...prev };
      if (copy[key]?.s === next) delete copy[key];
      else copy[key] = { s: next, d: new Date().toISOString().slice(0, 10) };
      writeProgress(copy);
      return copy;
    });
    if (info) recordProgressMeta(key, info);
  };

  const handleImportProgress = (incoming: ProgressMap) => {
    setProgress((prev) => {
      const merged = { ...prev, ...incoming };
      writeProgress(merged);
      return merged;
    });
  };

  const handleRestoreSyncBundle = useCallback((bundle: RestoredSyncBundle) => {
    if (bundle.progressMeta) {
      setProgressMeta((prev) => {
        const merged = mergeProgressMeta(prev, bundle.progressMeta!);
        saveProgressMeta(merged);
        return merged;
      });
    }
    if (bundle.studyQueue) {
      setStudyQueue((prev) => {
        const seen = new Set(prev.map((q) => q.id));
        const merged = [...prev, ...bundle.studyQueue!.filter((q) => q && q.id && !seen.has(q.id))];
        saveStudyQueue(merged);
        return merged;
      });
    }
    if (bundle.selectedTopicIds) {
      setSelectedTopicIds((prev) => {
        const merged = Array.from(new Set([...prev, ...bundle.selectedTopicIds!]));
        saveSelectedTopicIds(merged);
        return merged;
      });
    }
    if (bundle.mockHistory) {
      setMockHistory((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        const merged = [...prev, ...bundle.mockHistory!.filter((r) => r && r.id && !seen.has(r.id))];
        merged.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        saveMockHistory(merged);
        return merged;
      });
    }
  }, []);

  const runAutoPush = useCallback(
    async (opts?: { keepalive?: boolean; force?: boolean }) => {
      const snap = syncSnapshotRef.current;
      if (!snap) return;
      const cfg = readSyncConfig();
      if (!cfg.autoSync || !isValidAppsScriptUrl(cfg.url)) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        saveSyncDirty(true);
        return;
      }
      if (syncInFlightRef.current) {
        pendingAutoSyncRef.current = true;
        return;
      }
      const digest = buildSyncDigest(snap);
      if (!digest) return;
      if (!opts?.force && !readSyncDirty() && digest === lastPushedDigestRef.current) return;

      syncInFlightRef.current = true;
      try {
        const res = await pushProgressToSheet(cfg.url, cfg.token, buildProgressPayload(snap), opts);
        if (res.ok && res.updatedAt) {
          lastPushedDigestRef.current = digest;
          saveSyncDirty(false);
          setLastSyncAt(res.updatedAt);
        } else {
          saveSyncDirty(true);
          if (!opts?.keepalive) {
            showToast('Offline or sync failed — saved locally and will retry when connected.');
          }
        }
      } finally {
        syncInFlightRef.current = false;
        if (pendingAutoSyncRef.current) {
          pendingAutoSyncRef.current = false;
          void runAutoPush();
        }
      }
    },
    [showToast],
  );

  useEffect(() => {
    const snap = { progress, progressMeta, studyQueue, mockHistory, selectedTopicIds };
    syncSnapshotRef.current = snap;

    if (!syncInitializedRef.current) {
      syncInitializedRef.current = true;
      lastPushedDigestRef.current = buildSyncDigest(snap);
      if (autoSyncEnabled && readSyncDirty() && (typeof navigator === 'undefined' || navigator.onLine)) {
        const cfg = readSyncConfig();
        if (isValidAppsScriptUrl(cfg.url)) {
          syncTimerRef.current = window.setTimeout(() => {
            syncTimerRef.current = null;
            void runAutoPush({ force: true });
          }, 2000);
        }
      }
      return;
    }
    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false;
      lastPushedDigestRef.current = buildSyncDigest(snap);
      saveSyncDirty(false);
      return;
    }
    const nextDigest = buildSyncDigest(snap);
    if (nextDigest && nextDigest !== lastPushedDigestRef.current) {
      saveSyncDirty(true);
    }
    if (!autoSyncEnabled) return;
    const cfg = readSyncConfig();
    if (!isValidAppsScriptUrl(cfg.url)) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void runAutoPush();
    }, 2500);

    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [progress, progressMeta, studyQueue, mockHistory, selectedTopicIds, autoSyncEnabled, runAutoPush]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && autoSyncEnabled && (syncTimerRef.current || readSyncDirty())) {
        if (syncTimerRef.current) {
          window.clearTimeout(syncTimerRef.current);
          syncTimerRef.current = null;
        }
        void runAutoPush({ keepalive: true });
      }
    };
    const onOnline = () => {
      if (autoSyncEnabled && readSyncDirty()) {
        void runAutoPush({ force: true });
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
    };
  }, [autoSyncEnabled, runAutoPush]);

  const handleExportProgressJson = useCallback(() => {
    const payload = buildProgressPayload({
      progress,
      progressMeta,
      studyQueue,
      mockHistory,
      selectedTopicIds,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civilsatlas-progress-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Exported progress JSON.');
  }, [progress, progressMeta, studyQueue, mockHistory, selectedTopicIds, showToast]);

  const handleImportProgressJsonFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          showToast('Invalid progress JSON file.');
          return;
        }
        const bundle: RestoredSyncBundle = {};
        if (parsed[TOPPERS_KEY] && typeof parsed[TOPPERS_KEY] === 'object' && !Array.isArray(parsed[TOPPERS_KEY])) {
          handleImportProgress(parsed[TOPPERS_KEY] as ProgressMap);
        }
        if (
          parsed[PROGRESS_META_KEY] &&
          typeof parsed[PROGRESS_META_KEY] === 'object' &&
          !Array.isArray(parsed[PROGRESS_META_KEY])
        ) {
          bundle.progressMeta = parsed[PROGRESS_META_KEY] as ProgressMetaMap;
        }
        if (Array.isArray(parsed['civilsatlas-study-queue-v1'])) {
          bundle.studyQueue = parsed['civilsatlas-study-queue-v1'] as PracticeQuestion[];
        }
        if (Array.isArray(parsed['civilsatlas-mock-history-v1'])) {
          bundle.mockHistory = parsed['civilsatlas-mock-history-v1'] as MockSessionRecord[];
        }
        if (Array.isArray(parsed['civilsatlas-selected-topics-v1'])) {
          bundle.selectedTopicIds = (parsed['civilsatlas-selected-topics-v1'] as unknown[]).map(String);
        }
        if (parsed[GS_KEY] && typeof parsed[GS_KEY] === 'object' && !Array.isArray(parsed[GS_KEY])) {
          try {
            const existingRaw = localStorage.getItem(GS_KEY);
            const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
            localStorage.setItem(GS_KEY, JSON.stringify({ ...existing, ...(parsed[GS_KEY] as Record<string, unknown>) }));
          } catch {
            // ignore
          }
        }
        try {
          for (const [k, v] of Object.entries(parsed)) {
            if ((k.startsWith('pre-') || k.startsWith('soc-')) && typeof v === 'string') {
              localStorage.setItem(k, v);
            }
          }
        } catch {
          // ignore
        }
        handleRestoreSyncBundle(bundle);
        showToast('Progress imported into dashboard.');
      } catch {
        showToast('Could not parse JSON file.');
      }
    },
    [handleRestoreSyncBundle, showToast],
  );

  const handleToggleQueueQuestion = useCallback(
    (q: PracticeQuestion) => {
      setStudyQueue((prev) => {
        const exists = prev.some((x) => x.id === q.id);
        const next = exists ? prev.filter((x) => x.id !== q.id) : [...prev, q];
        saveStudyQueue(next);
        showToast(exists ? 'Removed from study queue' : `Added to queue (${next.length} selected)`);
        return next;
      });
    },
    [showToast],
  );

  const handleAddManyQueueQuestions = useCallback((qs: PracticeQuestion[]) => {
    setStudyQueue((prev) => {
      const seen = new Set(prev.map((x) => x.id));
      const additions = qs.filter((q) => !seen.has(q.id));
      const next = [...prev, ...additions];
      saveStudyQueue(next);
      return next;
    });
  }, []);

  const handleUpdateQueueMarks = useCallback((id: string, marks: number) => {
    setStudyQueue((prev) => {
      const next = prev.map((q) => (q.id === id ? { ...q, marks } : q));
      saveStudyQueue(next);
      return next;
    });
  }, []);

  const handleClearQueue = useCallback(() => {
    setStudyQueue([]);
    saveStudyQueue([]);
  }, []);

  const handleToggleTopicId = useCallback((id: string) => {
    setSelectedTopicIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveSelectedTopicIds(next);
      return next;
    });
  }, []);

  const handleClearTopics = useCallback(() => {
    setSelectedTopicIds([]);
    saveSelectedTopicIds([]);
  }, []);

  const handleSaveMockSession = useCallback(
    (record: MockSessionRecord) => {
      setMockHistory((prev) => {
        const next = [record, ...prev];
        saveMockHistory(next);
        return next;
      });
      showToast('Session and outlines saved locally.');
    },
    [showToast],
  );

  const handleDeleteMockHistory = useCallback((id: string) => {
    setMockHistory((prev) => {
      const next = prev.filter((r) => r.id !== id);
      saveMockHistory(next);
      return next;
    });
  }, []);

  const handleNavigate = (next: AppView) => {
    setView(next);
    setMenuOpen(false);
    try {
      const targetHash = next === 'home' ? '' : `#${next}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash || window.location.pathname + window.location.search);
      }
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetToppers = () => {
    setQueryInput('');
    setQuery('');
    setPaper('');
    setTopicId('');
    setExtra('');
    setStatusFilter('');
    setPage(1);
  };

  const handleToggleBrokenPdf = useCallback(
    (itemKey: string, url: string, bookletMeta?: ProgressItemMeta) => {
      const u = String(url || '').trim();
      if (!u) return;
      const targetKey = getBrokenPdfKey(itemKey, u);
      const candidates = [`copy:${u}`, `opt:${u}`, `soc:${u}`, `link:${u}`];
      const wasBroken = candidates.some((ck) => progress[ck]?.s === 'broken');

      setProgress((prev) => {
        const copy = { ...prev };
        const alreadyBroken = candidates.some((ck) => copy[ck]?.s === 'broken');
        if (alreadyBroken) {
          for (const ck of candidates) {
            if (copy[ck]?.s === 'broken') delete copy[ck];
          }
        } else {
          copy[targetKey] = { s: 'broken', d: new Date().toISOString().slice(0, 10) };
        }
        writeProgress(copy);
        return copy;
      });

      if (!wasBroken) {
        recordProgressMeta(targetKey, {
          title: bookletMeta?.title || prettifyUrlFilename(u),
          subtitle: bookletMeta?.subtitle || 'PDF link not working',
          url: u,
          page: 1,
        });
        showToast('Marked entire PDF link as broken.');
      } else {
        showToast('Removed broken link mark for this PDF.');
      }
    },
    [progress, recordProgressMeta, showToast],
  );

  const renderStatusButtons = (
    key: string,
    info?: ProgressItemMeta,
    pdfUrl?: string,
    brokenMeta?: ProgressItemMeta,
  ) => {
    const st = getStatus(key);
    const isQ = isQuestionProgressKey(key);
    const isBroken = Boolean(pdfUrl && brokenPdfUrls.has(pdfUrl));
    return (
      <>
        <button
          type="button"
          onClick={() => handleSetStatus(key, 'done', info)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors"
          style={
            st === 'done'
              ? { backgroundColor: 'var(--done-soft)', borderColor: 'var(--done-border)', color: 'var(--done)' }
              : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
          }
        >
          <Check className="h-3 w-3" aria-hidden="true" />
          {st === 'done' ? 'Done' : 'Mark Done'}
        </button>
        <button
          type="button"
          onClick={() => handleSetStatus(key, 'review', info)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors"
          style={
            st === 'review'
              ? { backgroundColor: 'var(--review-soft)', borderColor: 'var(--review-border)', color: 'var(--review)' }
              : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
          }
        >
          <Bookmark className="h-3 w-3" aria-hidden="true" />
          {st === 'review' ? 'In Review' : 'Review'}
        </button>
        {isQ && (
          <button
            type="button"
            title="Topper did not attempt this specific question"
            onClick={() => handleSetStatus(key, 'na', info)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors"
            style={
              st === 'na'
                ? { backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }
                : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }
            }
          >
            <Ban className="h-3 w-3" aria-hidden="true" />
            {st === 'na' ? 'Question N/A' : 'N/A'}
          </button>
        )}
        {pdfUrl && (
          <button
            type="button"
            title="Mark entire PDF link as not working across all questions"
            onClick={() => handleToggleBrokenPdf(key, pdfUrl, brokenMeta)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors"
            style={
              isBroken
                ? { backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }
                : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }
            }
          >
            <Link2Off className="h-3 w-3" aria-hidden="true" />
            {isBroken ? 'PDF Broken' : 'Broken PDF'}
          </button>
        )}
      </>
    );
  };

  const startNum = results && results.total > 0 ? (results.page - 1) * results.limit + 1 : 0;
  const endNum = results
    ? Math.min(results.total, startNum + (results.groups?.length || results.rows?.length || results.toppers?.length || 0) - 1)
    : 0;

  return (
    <div className="flex min-h-screen flex-col" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}>
      {/* Clean Header with Hamburger Menu */}
      <header
        className="sticky top-0 z-40 border-b"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="font-display shrink-0 cursor-pointer text-lg font-semibold tracking-tight whitespace-nowrap sm:text-xl"
            style={{ color: 'var(--text-primary)' }}
          >
            CivilsAtlas
          </button>

          <div className="flex items-center gap-2.5">
            {exportsEnabled && (
              <button
                type="button"
                onClick={() =>
                  void downloadApiFile(
                    '/api/download-gh-patch.zip',
                    'CivilsAtlas-GH-Patch.zip',
                    'application/zip',
                    showToast,
                  )
                }
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Patch ZIP
              </button>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-controls="main-nav-drawer"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              {menuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      {/* Slide-over Hamburger Menu Drawer */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          style={{ backgroundColor: 'rgba(14, 17, 22, 0.5)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuOpen(false);
          }}
        >
          <aside
            id="main-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
            className="flex h-full w-full max-w-xs flex-col border-l shadow-2xl"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
          >
            <div
              className="flex items-center justify-between border-b px-5 py-4"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <span className="font-display text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                CivilsAtlas
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Archive modules">
              {MENU_ITEMS.filter((item) => !item.devOnly || exportsEnabled).map((item) => {
                const active = view === item.view;
                return (
                  <button
                    key={item.view}
                    type="button"
                    onClick={() => handleNavigate(item.view)}
                    className="mb-1 flex w-full cursor-pointer flex-col items-start rounded-lg px-3.5 py-2.5 text-left transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    <span className="text-sm font-semibold">{item.label}</span>
                    <span
                      className="text-xs"
                      style={{ color: active ? 'var(--accent)' : 'var(--text-muted)', opacity: active ? 0.85 : 1 }}
                    >
                      {item.subtitle}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div
              className="space-y-2 border-t p-4"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSyncOpen(true);
                }}
                className="w-full cursor-pointer rounded-md border px-3.5 py-2 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                Save &amp; Sync Progress
              </button>
              <button
                type="button"
                onClick={() => setDark((d) => !d)}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                {dark ? <Sun className="h-3.5 w-3.5" aria-hidden="true" /> : <Moon className="h-3.5 w-3.5" aria-hidden="true" />}
                {dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              </button>
              {exportsEnabled && (
                <div className="space-y-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      void downloadApiFile(
                        '/api/download-gh-patch.zip',
                        'CivilsAtlas-GH-Patch.zip',
                        'application/zip',
                        showToast,
                      )
                    }
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Patch ZIP (Changed Files)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void downloadApiFile(
                        '/api/download-github-pages.zip',
                        'CivilsAtlas-GitHubPages.zip',
                        'application/zip',
                        showToast,
                      )
                    }
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Full GitHub Pages ZIP
                  </button>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void downloadApiFile('/api/code.gs', 'Code.gs', 'text/plain', showToast)}
                      className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      Code.gs
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadApiFile(
                          '/api/download-production.zip',
                          'CivilsAtlas-Production.zip',
                          'application/zip',
                          showToast,
                        )
                      }
                      className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      Server ZIP
                    </button>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {/* Quiet Sub-toolbar on archive pages */}
        {view !== 'home' && (
          <div
            className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b pb-3 text-xs"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => handleNavigate('home')}
                className="cursor-pointer font-medium hover:underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('progress')}
                className="cursor-pointer font-medium hover:underline"
                style={{ color: view === 'progress' ? 'var(--accent)' : 'var(--text-secondary)' }}
              >
                Progress{doneCount + reviewCount + naCount + brokenCount > 0 ? ` (${doneCount + reviewCount + naCount + brokenCount})` : ''}
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('studio')}
                className="cursor-pointer font-medium hover:underline"
                style={{ color: view === 'studio' ? 'var(--accent)' : 'var(--text-secondary)' }}
              >
                Mock &amp; Brainstorm{studyQueue.length ? ` (${studyQueue.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('sociology')}
                className="cursor-pointer font-medium hover:underline"
                style={{ color: view === 'sociology' ? 'var(--accent)' : 'var(--text-secondary)' }}
              >
                Sociology Optional
              </button>
              {exportsEnabled && (
                <button
                  type="button"
                  onClick={() => handleNavigate('diagnostics')}
                  className="cursor-pointer font-medium hover:underline"
                  style={{ color: view === 'diagnostics' ? 'var(--accent)' : 'var(--text-secondary)' }}
                >
                  Fix Report &amp; Downloads
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSyncOpen(true)}
                className="cursor-pointer rounded-md border px-3 py-1.5 font-medium whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                Save &amp; Sync
              </button>
              <button
                type="button"
                onClick={() => setDark((d) => !d)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 py-1.5 font-medium whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                {dark ? <Sun className="h-3.5 w-3.5" aria-hidden="true" /> : <Moon className="h-3.5 w-3.5" aria-hidden="true" />}
                {dark ? 'Light' : 'Dark'}
              </button>
            </div>
          </div>
        )}

        {view === 'home' && (
          <LandingView
            meta={meta}
            loadStatus={loadStatus}
            onNavigate={handleNavigate}
          />
        )}

        {view === 'progress' && (
          <ProgressDashboardView
            meta={meta}
            progress={progress}
            progressMeta={progressMeta}
            studyQueue={studyQueue}
            mockHistory={mockHistory}
            selectedTopicIds={selectedTopicIds}
            activeModes={activeModes}
            activePace={activePace}
            onSetStatus={handleSetStatus}
            onToggleBrokenPdf={handleToggleBrokenPdf}
            onOpenSync={() => setSyncOpen(true)}
            onOpenPdf={setPreviewTarget}
            onNavigate={handleNavigate}
            onExportJson={handleExportProgressJson}
            onImportJsonFile={(file) => void handleImportProgressJsonFile(file)}
            lastSyncAt={lastSyncAt}
            autoSyncEnabled={autoSyncEnabled}
          />
        )}

        {view === 'studio' && (
          <MockStudioView
            meta={meta}
            gsReady={Boolean(loadStatus?.modulesReady.gs || loadStatus?.modulesReady.toppers)}
            queue={studyQueue}
            selectedTopicIds={selectedTopicIds}
            history={mockHistory}
            activeModes={activeModes}
            activePace={activePace}
            onChangeModes={setActiveModes}
            onChangePace={setActivePace}
            onToggleQuestion={handleToggleQueueQuestion}
            onAddManyQuestions={handleAddManyQueueQuestions}
            onUpdateMarks={handleUpdateQueueMarks}
            onClearQueue={handleClearQueue}
            onToggleTopicId={handleToggleTopicId}
            onClearTopics={handleClearTopics}
            onStartSession={setActiveMock}
            onOpenPdf={setPreviewTarget}
            onDeleteHistory={handleDeleteMockHistory}
            onToast={showToast}
          />
        )}

        {view === 'gs' && (
          <GsBankView
            ready={Boolean(loadStatus?.modulesReady.gs)}
            onOpenPdf={setPreviewTarget}
            selectedIds={selectedQuestionIds}
            onToggleSelect={handleToggleQueueQuestion}
          />
        )}

        {view === 'essay' && (
          <EssayView ready={Boolean(loadStatus?.modulesReady.essay)} onOpenPdf={setPreviewTarget} />
        )}

        {view === 'optionals' && (
          <OptionalsView
            ready={Boolean(loadStatus?.modulesReady.optionals)}
            onOpenPdf={setPreviewTarget}
            selectedIds={selectedQuestionIds}
            onToggleSelect={handleToggleQueueQuestion}
          />
        )}

        {view === 'sociology' && (
          <SociologyView
            ready={Boolean(loadStatus?.modulesReady.sociology)}
            onOpenPdf={setPreviewTarget}
            selectedIds={selectedQuestionIds}
            onToggleSelect={handleToggleQueueQuestion}
          />
        )}

        {view === 'prelims' && <PrelimsView />}

        {view === 'diagnostics' &&
          exportsEnabled &&
          (!meta ? (
            <LoadingPanel status={loadStatus} onRetry={(f) => void handleRetryLoad(f)} />
          ) : (
            <DiagnosticsView
              meta={meta}
              exportsEnabled={exportsEnabled}
              onRefreshCache={() => void handleRetryLoad(true)}
              onToast={showToast}
            />
          ))}

        {view === 'toppers' && (
          <>
            <section className="flex flex-wrap items-end justify-between gap-4 border-b pb-5" style={{ borderColor: 'var(--border-hairline)' }}>
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                  Topper Answer Copies &amp; Questions
                </h1>
                <p className="mt-1.5 max-w-[68ch] text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Compare multiple toppers on the same prompt, filter by official syllabus topics, and open the exact
                  answer page inside each PDF booklet.
                </p>
              </div>
              <div className="font-mono-num flex flex-wrap gap-5 text-xs">
                <div>
                  <span className="text-base font-medium" style={{ color: 'var(--done)' }}>
                    {topperQDone.toLocaleString()}
                  </span>{' '}
                  <span style={{ color: 'var(--text-muted)' }}>
                    {topperQDone === 1 ? 'question done' : 'questions done'}
                  </span>
                </div>
                <div>
                  <span className="text-base font-medium" style={{ color: 'var(--done)' }}>
                    {topperBookletDone.toLocaleString()}
                  </span>{' '}
                  <span style={{ color: 'var(--text-muted)' }}>
                    {topperBookletDone === 1 ? 'booklet done' : 'booklets done'}
                  </span>
                </div>
                <div>
                  <span className="text-base font-medium" style={{ color: 'var(--review)' }}>
                    {(topperQReview + topperBookletReview).toLocaleString()}
                  </span>{' '}
                  <span style={{ color: 'var(--text-muted)' }}>in review</span>
                </div>
                {topperQNa > 0 && (
                  <div>
                    <span className="text-base font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {topperQNa.toLocaleString()}
                    </span>{' '}
                    <span style={{ color: 'var(--text-muted)' }}>Q N/A</span>
                  </div>
                )}
                {brokenCount > 0 && (
                  <div>
                    <span className="text-base font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {brokenCount.toLocaleString()}
                    </span>{' '}
                    <span style={{ color: 'var(--text-muted)' }}>
                      {brokenCount === 1 ? 'broken PDF' : 'broken PDFs'}
                    </span>
                  </div>
                )}
              </div>
            </section>

            <div className="mt-6">
              {!meta ? (
                <LoadingPanel status={loadStatus} onRetry={(force) => void handleRetryLoad(force)} />
              ) : (
                <>
                  <div
                    className="inline-flex flex-wrap gap-1 rounded-lg p-1"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                    role="tablist"
                    aria-label="Browse mode"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={toppersTab === 'compare'}
                      onClick={() => {
                        setToppersTab('compare');
                        setExtra('');
                        setPage(1);
                      }}
                      className="font-mono-num cursor-pointer rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap"
                      style={
                        toppersTab === 'compare'
                          ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }
                          : { color: 'var(--text-secondary)' }
                      }
                    >
                      Compare by Question ({meta.stats.groups.toLocaleString()})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={toppersTab === 'allq'}
                      onClick={() => {
                        setToppersTab('allq');
                        setExtra('');
                        setPage(1);
                      }}
                      className="font-mono-num cursor-pointer rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap"
                      style={
                        toppersTab === 'allq'
                          ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }
                          : { color: 'var(--text-secondary)' }
                      }
                    >
                      All Questions ({meta.stats.questions.toLocaleString()})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={toppersTab === 'topper'}
                      onClick={() => {
                        setToppersTab('topper');
                        setExtra('');
                        setPage(1);
                      }}
                      className="font-mono-num cursor-pointer rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap"
                      style={
                        toppersTab === 'topper'
                          ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }
                          : { color: 'var(--text-secondary)' }
                      }
                    >
                      Browse by Topper ({meta.stats.toppers.toLocaleString()})
                    </button>
                  </div>

                  <section
                    className="mt-4 grid grid-cols-1 gap-2.5 rounded-lg border p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.8fr)_repeat(4,minmax(0,1fr))_auto]"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="relative sm:col-span-2 lg:col-span-1">
                      <Search
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                        style={{ color: 'var(--text-muted)' }}
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={queryInput}
                        onChange={(e) => setQueryInput(e.target.value)}
                        placeholder="Search question, topic, topper, AIR, or institute…"
                        className="w-full rounded-md border py-2 pr-3 pl-9 text-sm"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>
                    <select
                      aria-label="Paper"
                      value={paper}
                      onChange={(e) => {
                        setPaper(e.target.value);
                        setTopicId('');
                        setPage(1);
                      }}
                      className="rounded-md border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <option value="">All Papers</option>
                      {meta.papers.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Syllabus topic"
                      value={topicId}
                      onChange={(e) => {
                        setTopicId(e.target.value);
                        setPage(1);
                      }}
                      className="rounded-md border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <option value="">All Syllabus Topics</option>
                      {filteredSyllabusNodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.label.length > 64 ? `${n.label.slice(0, 61)}…` : n.label}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={toppersTab === 'compare' ? 'Minimum toppers' : 'Year'}
                      value={extra}
                      onChange={(e) => {
                        setExtra(e.target.value);
                        setPage(1);
                      }}
                      className="rounded-md border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {toppersTab === 'compare' ? (
                        <>
                          <option value="">Any attempt count</option>
                          <option value="2">2+ toppers</option>
                          <option value="3">3+ toppers</option>
                          <option value="5">5+ toppers</option>
                          <option value="10">10+ toppers</option>
                        </>
                      ) : (
                        <>
                          <option value="">All Years</option>
                          {meta.years.map((y) => (
                            <option key={y} value={String(y)}>
                              {y}
                            </option>
                          ))}
                        </>
                      )}
                    </select>
                    <select
                      aria-label="Progress status"
                      value={statusFilter}
                      onChange={(e) => {
                        setStatusFilter(e.target.value as '' | 'done' | 'review' | 'na' | 'broken' | 'pending');
                        setPage(1);
                      }}
                      className="rounded-md border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <option value="">All Statuses</option>
                      <option value="done">Completed</option>
                      <option value="review">For Review</option>
                      <option value="na">Question N/A</option>
                      <option value="broken">Broken PDF Link</option>
                      <option value="pending">Not Started</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleResetToppers}
                      className="cursor-pointer rounded-md border px-4 py-2 text-sm font-medium whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      Reset
                    </button>
                  </section>

                  <div className="font-mono-num mt-4 flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                    {searching && <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--accent)' }} aria-hidden="true" />}
                    {searching
                      ? 'Updating results…'
                      : searchError
                        ? searchError
                        : results && results.total > 0
                          ? `Showing ${startNum.toLocaleString()}–${endNum.toLocaleString()} of ${results.total.toLocaleString()} results · Page ${results.page} of ${results.totalPages}`
                          : 'No matching entries.'}
                  </div>

                  {searching && (
                    <div className="mt-2 h-1 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                      <div className="animate-indeterminate h-full rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
                    </div>
                  )}

                  <div className={`mt-3 space-y-3 transition-opacity duration-150 ${searching ? 'opacity-65' : 'opacity-100'}`}>
                    {toppersTab === 'compare' &&
                      results?.groups?.map((g) => {
                        const isOpen = expandedGroups[g.key] ?? g.items.length <= 3;
                        return (
                          <article
                            key={g.key}
                            className="rounded-lg border p-4 sm:p-5"
                            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                                  {g.items.length} topper {g.items.length === 1 ? 'attempt' : 'attempts'} · {g.papers.join(', ') || 'GS'}
                                </div>
                                <h3 className="mt-1.5 text-base font-semibold leading-snug">{g.text}</h3>
                              </div>
                              {(() => {
                                const qId = `topgrp:${g.key}`;
                                const isSel = selectedQuestionIds.has(qId);
                                const first = g.items[0];
                                return (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleQueueQuestion({
                                        id: qId,
                                        text: g.text,
                                        paper: g.papers[0] || 'GS',
                                        subject: g.papers[0] || 'GS',
                                        marks: 10,
                                        source: first ? `${first.topper} (${first.source || 'Archive'})` : undefined,
                                        url: first?.url,
                                        page: first?.page || 1,
                                        isDrive: first?.isDrive,
                                        isLegacyVision: first?.isLegacyVision,
                                      })
                                    }
                                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
                                    style={
                                      isSel
                                        ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                                        : { backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
                                    }
                                  >
                                    {isSel ? <Check className="h-3 w-3" aria-hidden="true" /> : <Plus className="h-3 w-3" aria-hidden="true" />}
                                    {isSel ? 'Selected' : 'Select'}
                                  </button>
                                );
                              })()}
                            </div>
                            <button
                              type="button"
                              onClick={() => setExpandedGroups((prev) => ({ ...prev, [g.key]: !isOpen }))}
                              className="mt-2.5 inline-flex cursor-pointer items-center gap-1 text-xs font-medium"
                              style={{ color: 'var(--accent)' }}
                            >
                              <ChevronDown
                                className={`h-3.5 w-3.5 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                                aria-hidden="true"
                              />
                              {isOpen ? 'Hide' : 'Compare all'} {g.items.length} topper {g.items.length === 1 ? 'copy' : 'copies'}
                            </button>
                            {isOpen && (
                              <ul className="mt-3 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                                {g.items.map((it, idx) => {
                                  const key = `ans:${it.url}#p${it.page}`;
                                  const itemMeta: ProgressItemMeta = {
                                    title: g.text,
                                    subtitle: `${it.topper}${it.air ? ` · AIR ${it.air}` : ''}${it.year ? ` · ${it.year}` : ''} · ${it.paper || 'GS'} · p.${it.page}`,
                                    url: it.url,
                                    page: it.page,
                                  };
                                  return (
                                    <li
                                      key={`${it.url}-${it.page}-${idx}`}
                                      className="flex flex-wrap items-start justify-between gap-3 border-b py-3 last:border-b-0 last:pb-0"
                                      style={{ borderColor: 'var(--border-hairline)' }}
                                    >
                                      <div className="min-w-0 flex-1 basis-60">
                                        <div className="text-sm font-medium">
                                          {it.topper}
                                          {it.air ? ` · AIR ${it.air}` : ''}
                                          {it.year ? ` · ${it.year}` : ''}
                                        </div>
                                        <div className="font-mono-num mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                                          {it.paper || 'GS'} · {it.source || 'Archive'} · p.{it.page}
                                          {it.isDrive ? ' · Drive' : ''}
                                        </div>
                                        {it.isLegacyVision && (
                                          <p className="mt-1 text-xs" style={{ color: 'var(--review)' }}>
                                            Unavailable on VisionIAS (HTTP 403) — archive search fallback available
                                          </p>
                                        )}
                                        {brokenPdfUrls.has(it.url) && (
                                          <p className="mt-1 inline-flex items-center gap-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                                            <Link2Off className="h-3 w-3" aria-hidden="true" />
                                            Marked as broken PDF link
                                          </p>
                                        )}
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {renderStatusButtons(key, itemMeta, it.url, {
                                          title: `${it.topper} — ${it.paper || 'GS'} Booklet`,
                                          subtitle: `Link not working · ${it.source || 'Archive'}${it.year ? ` · ${it.year}` : ''}`,
                                          url: it.url,
                                          page: 1,
                                        })}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPreviewTarget({
                                              key,
                                              title: `${it.topper} — ${it.paper || 'GS'}`,
                                              subtitle: g.text.slice(0, 120),
                                              url: it.url,
                                              page: it.page,
                                              isLegacyVision: it.isLegacyVision,
                                              isDrive: it.isDrive,
                                            })
                                          }
                                          className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                                          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                                        >
                                          Open p.{it.page}
                                        </button>
                                      </div>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </article>
                        );
                      })}

                    {toppersTab === 'allq' &&
                      results?.rows?.map((r, idx) => {
                        const key = `ans:${r.url}#p${r.page}`;
                        const itemMeta: ProgressItemMeta = {
                          title: r.text,
                          subtitle: `${r.topper}${r.air ? ` · AIR ${r.air}` : ''}${r.year ? ` · ${r.year}` : ''} · ${r.paper || 'GS'} · p.${r.page}`,
                          url: r.url,
                          page: r.page,
                        };
                        const st = getStatus(key);
                        return (
                          <article
                            key={`${r.url}-${r.page}-${idx}`}
                            className="flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4 sm:p-5"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor:
                                st === 'done'
                                  ? 'var(--done-border)'
                                  : st === 'review'
                                    ? 'var(--review-border)'
                                    : st === 'na' || brokenPdfUrls.has(r.url)
                                      ? 'var(--border-strong)'
                                      : 'var(--border-hairline)',
                            }}
                          >
                            <div className="min-w-0 flex-1 basis-72">
                              <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                                {[r.paper || 'GS', r.topper, r.air ? `AIR ${r.air}` : '', r.year || '', r.source || '', `p.${r.page}`]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                              <h3 className="mt-1.5 text-base font-semibold leading-snug">{r.text}</h3>
                              {r.isLegacyVision && (
                                <p className="mt-1 text-xs" style={{ color: 'var(--review)' }}>
                                  Unavailable on VisionIAS (HTTP 403) — archive search fallback available
                                </p>
                              )}
                              {brokenPdfUrls.has(r.url) && (
                                <p className="mt-1 inline-flex items-center gap-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                                  <Link2Off className="h-3 w-3" aria-hidden="true" />
                                  Marked as broken PDF link
                                </p>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(() => {
                                const qId = `topq:${r.url}:${r.page}`;
                                const isSel = selectedQuestionIds.has(qId);
                                return (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleQueueQuestion({
                                        id: qId,
                                        text: r.text,
                                        paper: r.paper || 'GS',
                                        subject: r.paper || 'GS',
                                        marks: 10,
                                        source: `${r.topper}${r.source ? ` · ${r.source}` : ''}`,
                                        url: r.url,
                                        page: r.page,
                                        isDrive: r.isDrive,
                                        isLegacyVision: r.isLegacyVision,
                                      })
                                    }
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
                                    style={
                                      isSel
                                        ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                                        : { backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
                                    }
                                  >
                                    {isSel ? <Check className="h-3 w-3" aria-hidden="true" /> : <Plus className="h-3 w-3" aria-hidden="true" />}
                                    {isSel ? 'Selected' : 'Select'}
                                  </button>
                                );
                              })()}
                              {renderStatusButtons(key, itemMeta, r.url, {
                                title: `${r.topper} — ${r.paper || 'GS'} Booklet`,
                                subtitle: `Link not working · ${r.source || 'Archive'}${r.year ? ` · ${r.year}` : ''}`,
                                url: r.url,
                                page: 1,
                              })}
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewTarget({
                                    key,
                                    title: `${r.topper} — ${r.paper || 'GS'}`,
                                    subtitle: r.text.slice(0, 120),
                                    url: r.url,
                                    page: r.page,
                                    isLegacyVision: r.isLegacyVision,
                                    isDrive: r.isDrive,
                                  })
                                }
                                className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                              >
                                Read p.{r.page}
                              </button>
                            </div>
                          </article>
                        );
                      })}

                    {toppersTab === 'topper' &&
                      results?.toppers?.map((t) => (
                        <article
                          key={`${t.name}-${t.year}-${t.air}`}
                          className="rounded-lg border p-4 sm:p-5"
                          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                        >
                          <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                            {[t.year || '', t.air ? `AIR ${t.air}` : '', `${t.copies.length} booklets`].filter(Boolean).join(' · ')}
                          </div>
                          <h3 className="mt-1 text-base font-semibold">{t.name}</h3>
                          <ul className="mt-3 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                            {t.copies.map((c, idx) => {
                              const key = `copy:${c.url}`;
                              const itemMeta: ProgressItemMeta = {
                                title: `${t.name} — ${c.paper || 'GS'} Booklet`,
                                subtitle: `${c.source || 'Archive'}${t.year ? ` · ${t.year}` : ''}${c.questionCount > 0 ? ` · ${c.questionCount} questions` : ''}`,
                                url: c.url,
                                page: 1,
                              };
                              return (
                                <li
                                  key={`${c.url}-${idx}`}
                                  className="flex flex-wrap items-start justify-between gap-3 border-b py-3 last:border-b-0 last:pb-0"
                                  style={{ borderColor: 'var(--border-hairline)' }}
                                >
                                  <div className="min-w-0 flex-1 basis-60">
                                    <div className="text-sm">
                                      {c.paper || 'GS'} · {c.source || 'Source'} ·{' '}
                                      {c.questionCount > 0 ? `${c.questionCount} questions` : 'Link only'}
                                    </div>
                                    {c.isLegacyVision && (
                                      <p className="mt-1 text-xs" style={{ color: 'var(--review)' }}>
                                        Unavailable on VisionIAS (HTTP 403) — archive search fallback available
                                      </p>
                                    )}
                                    {brokenPdfUrls.has(c.url) && (
                                      <p className="mt-1 inline-flex items-center gap-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                                        <Link2Off className="h-3 w-3" aria-hidden="true" />
                                        Marked as broken PDF link
                                      </p>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {renderStatusButtons(key, itemMeta, c.url, {
                                      title: `${t.name} — ${c.paper || 'GS'} Booklet`,
                                      subtitle: `Link not working · ${c.source || 'Archive'}${t.year ? ` · ${t.year}` : ''}`,
                                      url: c.url,
                                      page: 1,
                                    })}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewTarget({
                                          key,
                                          title: `${t.name} — ${c.paper || 'GS'}`,
                                          subtitle: `${c.source || 'Archive'}${t.year ? ` · ${t.year}` : ''}`,
                                          url: c.url,
                                          page: 1,
                                          isLegacyVision: c.isLegacyVision,
                                          isDrive: c.isDrive,
                                        })
                                      }
                                      className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                                    >
                                      Open Booklet
                                    </button>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        </article>
                      ))}
                  </div>

                  {results && results.total > results.limit && (
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        disabled={results.page <= 1 || searching}
                        onClick={() => {
                          setPage((p) => Math.max(1, p - 1));
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-3.5 py-2 text-xs font-medium disabled:opacity-45"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        Prev
                      </button>
                      <span className="font-mono-num text-xs" style={{ color: 'var(--text-secondary)' }}>
                        Page {results.page} of {results.totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={results.page >= results.totalPages || searching}
                        onClick={() => {
                          setPage((p) => Math.min(results.totalPages, p + 1));
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-3.5 py-2 text-xs font-medium disabled:opacity-45"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                      >
                        Next
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </main>

      <footer
        className="border-t px-4 py-6 text-xs sm:px-6"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
      >
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-4">
          <div>
            <span className="font-display text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              CivilsAtlas
            </span>
            <span className="ml-3">Open UPSC Answer-Writing &amp; Topper Study Workspace</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => handleNavigate('studio')} className="cursor-pointer hover:underline">
              Mock &amp; Brainstorm
            </button>
            <button type="button" onClick={() => handleNavigate('toppers')} className="cursor-pointer hover:underline">
              Toppers
            </button>
            <button type="button" onClick={() => handleNavigate('gs')} className="cursor-pointer hover:underline">
              GS Bank
            </button>
            <button type="button" onClick={() => handleNavigate('essay')} className="cursor-pointer hover:underline">
              Essay
            </button>
            <button type="button" onClick={() => handleNavigate('optionals')} className="cursor-pointer hover:underline">
              Optionals
            </button>
            <button type="button" onClick={() => handleNavigate('sociology')} className="cursor-pointer hover:underline">
              Sociology
            </button>
            <button type="button" onClick={() => handleNavigate('prelims')} className="cursor-pointer hover:underline">
              Prelims
            </button>
            <button type="button" onClick={() => setDark((d) => !d)} className="cursor-pointer hover:underline">
              {dark ? 'Light Mode' : 'Dark Mode'}
            </button>
          </div>
        </div>
      </footer>

      {/* Slim Sticky Duration Bar when questions are selected */}
      {studyQueue.length > 0 && !activeMock && (
        <div
          className="sticky bottom-0 z-30 border-t px-4 py-2.5 shadow-lg sm:px-6"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
        >
          <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-mono-num inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                <Clock className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} aria-hidden="true" />
                {studyQueue.length} {studyQueue.length === 1 ? 'Q' : 'Qs'} selected
              </span>
              <span className="font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                Brainstorm {formatDuration(queueTimeSummary.byMode.brainstorm)} · Write {formatDuration(queueTimeSummary.byMode.write)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClearQueue}
                className="cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-medium"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveMock({
                    title: `Rapid Brainstorm (${studyQueue.length} Qs)`,
                    testType: 'custom',
                    modes: ['brainstorm'],
                    pace: activePace,
                    questions: studyQueue,
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                Brainstorm
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('studio')}
                className="cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                Open Planner ({formatDuration(queueTimeSummary.totalMinutes)})
              </button>
            </div>
          </div>
        </div>
      )}

      {activeMock && (
        <MockRunner
          config={activeMock}
          onOpenPdf={setPreviewTarget}
          onSaveSession={handleSaveMockSession}
          onClose={() => setActiveMock(null)}
        />
      )}

      <PdfReaderModal
        target={previewTarget}
        status={previewTarget ? getStatus(previewTarget.key) : ''}
        isPdfBroken={Boolean(previewTarget?.url && brokenPdfUrls.has(previewTarget.url))}
        onSetStatus={(k, next) =>
          handleSetStatus(
            k,
            next,
            previewTarget
              ? {
                  title: previewTarget.title,
                  subtitle: previewTarget.subtitle,
                  url: previewTarget.url,
                  page: previewTarget.page,
                }
              : undefined,
          )
        }
        onToggleBrokenPdf={(k, url) =>
          handleToggleBrokenPdf(
            k,
            url,
            previewTarget
              ? {
                  title: previewTarget.title,
                  subtitle: `Link not working · ${previewTarget.subtitle}`,
                  url,
                  page: 1,
                }
              : undefined,
          )
        }
        onClose={() => setPreviewTarget(null)}
        onOpenSync={() => setSyncOpen(true)}
      />

      <SyncModal
        open={syncOpen}
        progress={progress}
        progressMeta={progressMeta}
        studyQueue={studyQueue}
        mockHistory={mockHistory}
        selectedTopicIds={selectedTopicIds}
        autoSyncEnabled={autoSyncEnabled}
        lastSyncAt={lastSyncAt}
        onAutoSyncChange={(enabled) => {
          setAutoSyncEnabled(enabled);
          if (enabled && syncSnapshotRef.current) {
            lastPushedDigestRef.current = buildSyncDigest(syncSnapshotRef.current);
          }
        }}
        onSynced={(updatedAt, direction) => {
          setLastSyncAt(updatedAt);
          saveSyncDirty(false);
          if (direction === 'pull') {
            skipNextAutoSyncRef.current = true;
          } else if (syncSnapshotRef.current) {
            lastPushedDigestRef.current = buildSyncDigest(syncSnapshotRef.current);
          }
        }}
        onImport={handleImportProgress}
        onRestoreBundle={handleRestoreSyncBundle}
        onOpenDashboard={() => handleNavigate('progress')}
        onClose={() => setSyncOpen(false)}
        onToast={showToast}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-md px-4 py-2 text-xs font-medium shadow-lg"
          style={{ backgroundColor: 'var(--text-primary)', color: 'var(--bg-surface)' }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
