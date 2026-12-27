import type {
  BrainstormOutline,
  MockSessionRecord,
  PracticeQuestion,
  StudyMode,
  StudyPace,
} from '../types';

export const QUEUE_STORAGE_KEY = 'civilsatlas-study-queue-v1';
export const HISTORY_STORAGE_KEY = 'civilsatlas-mock-history-v1';
export const SYLLABUS_SELECTION_KEY = 'civilsatlas-selected-topics-v1';

export interface StudyModeMeta {
  id: StudyMode;
  label: string;
  shortDesc: string;
  min10: number; // minutes for a 10-marker (150 words)
  min15: number; // minutes for a 15-marker (250 words)
  minEssay: number; // minutes for a 125-mark essay
}

export const STUDY_MODES: StudyModeMeta[] = [
  {
    id: 'brainstorm',
    label: 'Brainstorm',
    shortDesc: 'Rapid structure, keywords & dimensions (low-time mode)',
    min10: 2.0,
    min15: 3.0,
    minEssay: 12.0,
  },
  {
    id: 'read',
    label: 'Read',
    shortDesc: 'Carefully study topper script or model answer',
    min10: 4.0,
    min15: 6.0,
    minEssay: 20.0,
  },
  {
    id: 'revise',
    label: 'Revise',
    shortDesc: 'Quick scan of data, cases & value additions',
    min10: 2.0,
    min15: 3.0,
    minEssay: 10.0,
  },
  {
    id: 'recall',
    label: 'Recall',
    shortDesc: 'Active self-test before checking the reference',
    min10: 2.5,
    min15: 3.5,
    minEssay: 15.0,
  },
  {
    id: 'write',
    label: 'Write',
    shortDesc: 'Full handwritten answer under exam pacing',
    min10: 7.0,
    min15: 11.0,
    minEssay: 75.0,
  },
];

export const PACE_OPTIONS: Array<{ id: StudyPace; label: string; factor: number; desc: string }> = [
  { id: 'fast', label: 'Crunch (0.8×)', factor: 0.8, desc: 'Short on time' },
  { id: 'standard', label: 'Exam Pace (1.0×)', factor: 1.0, desc: 'Standard UPSC timing' },
  { id: 'deep', label: 'Thorough (1.3×)', factor: 1.3, desc: 'Deep learning & notes' },
];

export const MODE_MAP: Record<StudyMode, StudyModeMeta> = STUDY_MODES.reduce(
  (acc, m) => {
    acc[m.id] = m;
    return acc;
  },
  {} as Record<StudyMode, StudyModeMeta>,
);

export function getPaceFactor(pace: StudyPace): number {
  if (pace === 'fast') return 0.8;
  if (pace === 'deep') return 1.3;
  return 1.0;
}

export function getQuestionModeMinutes(marks: number, mode: StudyMode, pace: StudyPace): number {
  const m = MODE_MAP[mode];
  const base = marks >= 100 ? m.minEssay : marks >= 15 ? m.min15 : m.min10;
  return base * getPaceFactor(pace);
}

export function estimateQuestionMinutes(marks: number, modes: StudyMode[], pace: StudyPace): number {
  const active = modes.length ? modes : (['brainstorm'] as StudyMode[]);
  return active.reduce((sum, mode) => sum + getQuestionModeMinutes(marks, mode, pace), 0);
}

export function estimateSetBreakdown(questions: PracticeQuestion[], modes: StudyMode[], pace: StudyPace) {
  const byMode: Record<StudyMode, number> = {
    brainstorm: 0,
    read: 0,
    revise: 0,
    recall: 0,
    write: 0,
  };
  for (const q of questions) {
    const marks = q.marks || 10;
    for (const m of STUDY_MODES) {
      byMode[m.id] += getQuestionModeMinutes(marks, m.id, pace);
    }
  }
  const activeModes = modes.length ? modes : (['brainstorm'] as StudyMode[]);
  const totalMinutes = activeModes.reduce((sum, id) => sum + byMode[id], 0);
  return { byMode, totalMinutes };
}

export function estimateTopicMinutes(topicCount: number, modes: StudyMode[], pace: StudyPace): number {
  // Assume each syllabus sub-topic takes ~2 standard GS questions worth of engagement
  const equivQs: PracticeQuestion[] = Array.from({ length: topicCount * 2 }, (_, i) => ({
    id: `t-${i}`,
    text: '',
    paper: 'GS',
    subject: '',
    marks: i % 2 === 0 ? 10 : 15,
  }));
  return estimateSetBreakdown(equivQs, modes, pace).totalMinutes;
}

export function formatDuration(totalMinutes: number): string {
  const rounded = Math.max(0, Math.round(totalMinutes));
  if (rounded === 0) return '0 min';
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs} hr`;
  return `${hrs} hr ${mins} min`;
}

export function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function emptyOutline(): BrainstormOutline {
  return {
    intro: '',
    dimensions: '',
    examples: '',
    conclusion: '',
    notes: '',
  };
}

export function loadStudyQueue(): PracticeQuestion[] {
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PracticeQuestion[]) : [];
  } catch {
    return [];
  }
}

export function saveStudyQueue(items: PracticeQuestion[]) {
  try {
    localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function loadMockHistory(): MockSessionRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MockSessionRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveMockHistory(records: MockSessionRecord[]) {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(records.slice(0, 40)));
  } catch {
    // ignore
  }
}

export function loadSelectedTopicIds(): string[] {
  try {
    const raw = localStorage.getItem(SYLLABUS_SELECTION_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function saveSelectedTopicIds(ids: string[]) {
  try {
    localStorage.setItem(SYLLABUS_SELECTION_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}
