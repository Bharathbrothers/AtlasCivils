import type { MockSessionRecord, PracticeQuestion, ProgressMap } from '../types';
import { PROGRESS_META_KEY, type ProgressMetaMap } from './progressMeta';
import {
  HISTORY_STORAGE_KEY,
  QUEUE_STORAGE_KEY,
  SYLLABUS_SELECTION_KEY,
} from './studyTime';

export const TOPPERS_KEY = 'upsc-toppers-progress';
export const GS_KEY = 'upsc-progress';
export const SYNC_URL_KEY = 'bp-open-sync-url';
export const SYNC_TOKEN_KEY = 'bp-open-sync-token';
export const LAST_SYNC_KEY = 'civilsatlas-last-sync-at';
export const AUTO_SYNC_KEY = 'civilsatlas-auto-sync-enabled';
export const SYNC_DIRTY_KEY = 'civilsatlas-sync-dirty';

export interface SyncConfig {
  url: string;
  token: string;
  lastSyncAt: string;
  autoSync: boolean;
}

export interface ProgressSnapshot {
  progress: ProgressMap;
  progressMeta: ProgressMetaMap;
  studyQueue: PracticeQuestion[];
  mockHistory: MockSessionRecord[];
  selectedTopicIds: string[];
}

export interface PushSyncResult {
  ok: boolean;
  updatedAt?: string;
  doneCount?: number;
  reviewCount?: number;
  naCount?: number;
  brokenCount?: number;
  topperCount?: number;
  mockCount?: number;
  error?: string;
}

export function isValidAppsScriptUrl(url: string): boolean {
  return url.trim().startsWith('https://script.google.com/');
}

export function readSyncConfig(): SyncConfig {
  try {
    return {
      url: localStorage.getItem(SYNC_URL_KEY) || '',
      token: localStorage.getItem(SYNC_TOKEN_KEY) || '',
      lastSyncAt: localStorage.getItem(LAST_SYNC_KEY) || '',
      autoSync: localStorage.getItem(AUTO_SYNC_KEY) === 'true',
    };
  } catch {
    return { url: '', token: '', lastSyncAt: '', autoSync: false };
  }
}

export function saveSyncCredentials(url: string, token: string): void {
  try {
    localStorage.setItem(SYNC_URL_KEY, url.trim());
    localStorage.setItem(SYNC_TOKEN_KEY, token.trim());
  } catch {
    // ignore storage errors
  }
}

export function saveLastSyncAt(iso?: string): string {
  const val = iso || new Date().toISOString();
  try {
    localStorage.setItem(LAST_SYNC_KEY, val);
  } catch {
    // ignore storage errors
  }
  return val;
}

export function saveAutoSyncEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_SYNC_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function readSyncDirty(): boolean {
  try {
    return localStorage.getItem(SYNC_DIRTY_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveSyncDirty(dirty: boolean): void {
  try {
    localStorage.setItem(SYNC_DIRTY_KEY, dirty ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function buildProgressPayload(snapshot: ProgressSnapshot): Record<string, unknown> {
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
    [TOPPERS_KEY]: snapshot.progress,
    [PROGRESS_META_KEY]: snapshot.progressMeta,
    [GS_KEY]: gsData,
    [QUEUE_STORAGE_KEY]: snapshot.studyQueue,
    [HISTORY_STORAGE_KEY]: snapshot.mockHistory,
    [SYLLABUS_SELECTION_KEY]: snapshot.selectedTopicIds,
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
}

export function buildSyncDigest(snapshot: ProgressSnapshot): string {
  const payload = buildProgressPayload(snapshot);
  delete payload.exportedAt;
  try {
    return JSON.stringify(payload);
  } catch {
    return '';
  }
}

export async function pushProgressToSheet(
  url: string,
  token: string,
  payload: Record<string, unknown>,
  options?: { keepalive?: boolean },
): Promise<PushSyncResult> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed)) {
    return { ok: false, error: 'Invalid Apps Script /exec URL.' };
  }
  const body = JSON.stringify({
    action: 'save',
    token: token.trim(),
    data: payload,
  });
  const canKeepalive = Boolean(options?.keepalive && body.length < 58000);
  try {
    const res = await fetch(trimmed, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body,
      keepalive: canKeepalive,
    });
    const j = (await res.json().catch(() => ({}))) as PushSyncResult;
    if (!res.ok || j.ok === false) {
      return { ok: false, error: j.error || `HTTP ${res.status}` };
    }
    const updatedAt = saveLastSyncAt(j.updatedAt);
    return { ...j, ok: true, updatedAt };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
