export type AppView =
  | 'home'
  | 'progress'
  | 'studio'
  | 'toppers'
  | 'gs'
  | 'essay'
  | 'optionals'
  | 'sociology'
  | 'prelims'
  | 'diagnostics';

export type ToppersTab = 'compare' | 'allq' | 'topper';
export type ProgressStatus = 'done' | 'review' | 'na' | 'broken';

export interface FileLoadProgress {
  name: string;
  label: string;
  module: string;
  status: 'pending' | 'downloading' | 'cached' | 'parsing' | 'ready' | 'error';
  receivedBytes: number;
  totalBytes: number;
  percent: number | null;
  source?: string;
  error?: string;
}

export interface LoadStatusResponse {
  phase: 'idle' | 'downloading' | 'indexing' | 'ready' | 'error';
  message: string;
  elapsedMs: number;
  indexedRows: number;
  totalRows: number;
  overallPercent: number;
  files: FileLoadProgress[];
  modulesReady: {
    toppers: boolean;
    gs: boolean;
    essay: boolean;
    optionals: boolean;
    sociology: boolean;
    prelims: boolean;
  };
  error?: string;
  exportsEnabled?: boolean;
  ready: boolean;
}

export interface SyllabusNode {
  id: string;
  paper: string;
  label: string;
  title: string;
  kwCount: number;
}

export interface HostDiagnostic {
  host: string;
  uniqueUrls: number;
  questionRows: number;
  category: 'pdf-proxy' | 'drive' | 'legacy-403' | 'other';
  note: string;
}

export interface ArchiveMeta {
  stats: {
    questions: number;
    groups: number;
    toppers: number;
    copies: number;
    driveUrls: number;
    legacyVisionUrls: number;
    directPdfUrls: number;
    uniqueUrls: number;
    gsQuestions: number;
    gsPyqs: number;
    essays: number;
    essayPyqs: number;
    optionalBooklets: number;
    optionalSubjects: number;
    sociologyQuestions: number;
    sociologyFiles: number;
  };
  papers: string[];
  years: number[];
  syllabusNodes: SyllabusNode[];
  hosts: HostDiagnostic[];
  generated: string;
}

export interface CompareItem {
  url: string;
  page: number;
  topper: string;
  air: number;
  year: number;
  paper: string;
  source: string;
  isLegacyVision: boolean;
  isDrive: boolean;
}

export interface CompareGroup {
  key: string;
  text: string;
  papers: string[];
  items: CompareItem[];
}

export interface QuestionRow {
  url: string;
  page: number;
  text: string;
  topper: string;
  air: number;
  year: number;
  paper: string;
  source: string;
  isLegacyVision: boolean;
  isDrive: boolean;
}

export interface TopperCopyEntry {
  paper: string;
  source: string;
  url: string;
  questionCount: number;
  linkOnly: boolean;
  isLegacyVision: boolean;
  isDrive: boolean;
}

export interface TopperEntry {
  name: string;
  air: number;
  year: number;
  copies: TopperCopyEntry[];
}

export interface SearchResponse {
  mode: ToppersTab;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  groups?: CompareGroup[];
  rows?: QuestionRow[];
  toppers?: TopperEntry[];
}

export interface BookletQuestion {
  page: number;
  text: string;
}

export interface PreviewTarget {
  key: string;
  title: string;
  subtitle: string;
  url: string;
  page: number;
  isLegacyVision: boolean;
  isDrive: boolean;
}

export interface ProgressEntry {
  s: ProgressStatus;
  d: string;
}

export type ProgressMap = Record<string, ProgressEntry>;

// GS Bank
export interface GsMeta {
  totalQuestions: number;
  totalPyqs: number;
  totalFiles: number;
  papers: string[];
  subjects: string[];
  years: number[];
}

export interface GsQuestionItem {
  id: number;
  fileName: string;
  url: string;
  qNum: string;
  question: string;
  excerpt: string;
  paper: string;
  subject: string;
  page: number;
  isDrive: boolean;
  isLegacyVision: boolean;
}

export interface GsPyqItem {
  year: number;
  marks: string;
  question: string;
  topic: string;
  paper: string;
}

// Essay Sheet
export interface EssayEntry {
  id: number;
  fn: string;
  title: string;
  hwUrl: string;
  tyUrl: string;
  question: string;
  similar: Array<[string, number]>;
}

export interface EssayPyqEntry {
  question: string;
  year: number;
  categories: Array<[string, number]>;
}

export interface EssayResponse {
  generated: string;
  notebookLmUrl: string;
  essays: EssayEntry[];
  pyqs: EssayPyqEntry[];
}

// Optionals
export interface OptionalSyllabusNodeMeta {
  id: string;
  paper: string; // Theme / Paper (e.g. Paper I, Paper II)
  subTheme: string; // Main syllabus unit (before —)
  title: string; // Full syllabus node title
  topics: string[]; // Specific sub-topics (split after —)
  count: number;
}

export interface OptionalsMeta {
  totalBooklets: number;
  totalQuestions: number;
  subjects: Array<{ name: string; count: number; questionCount: number }>;
  years: number[];
  taxonomy: Record<string, OptionalSyllabusNodeMeta[]>;
}

export interface OptionalQuestionItem {
  id: string;
  topper: string;
  subject: string;
  url: string;
  air: number;
  year: number;
  source: string;
  page: number;
  text: string;
  paper: string; // Theme
  subTheme: string; // Sub-theme
  topic: string; // Specific topic/clause
  nodeId: string;
  isDrive: boolean;
  isLegacyVision: boolean;
}

export interface OptionalBookletItem {
  topper: string;
  subject: string;
  url: string;
  air: number;
  year: number;
  source: string;
  note: string;
  isDrive: boolean;
  isLegacyVision: boolean;
  questions: Array<{ page: number; text: string }>;
  themes?: string[];
  subThemes?: string[];
}

// Sociology
export interface SociologyTaxonomyTheme {
  theme: string;
  count: number;
  subThemes: Array<{
    subTheme: string;
    count: number;
    topics: Array<{ topic: string; count: number }>;
  }>;
}

export interface SociologyMeta {
  totalQuestions: number;
  totalFiles: number;
  totalPageIndex: number;
  files: Array<{ idx: number; name: string; fileId: string; url: string }>;
  papers: Array<{ name: string; count: number }>;
  themes: Array<{ paper: string; name: string; count: number }>;
  thinkers: Array<{ name: string; count: number }>;
  taxonomy: Record<string, SociologyTaxonomyTheme[]>;
}

export interface SociologyQuestionItem {
  fileIdx: number;
  fileName: string;
  url: string;
  page: number;
  question: string;
  excerpt: string;
  topic: string;
  paper: string;
  theme: string;
  subTheme: string;
  subTopic: string;
  thinkers: string[];
}

// Study Time Estimator & Mock/Brainstorm Studio
export type StudyMode = 'brainstorm' | 'read' | 'revise' | 'recall' | 'write';
export type StudyPace = 'fast' | 'standard' | 'deep';
export type PracticeTestType =
  | 'full'
  | 'half'
  | 'subject'
  | 'topic'
  | 'pyq'
  | 'essay'
  | 'brainstorm';

export interface PracticeQuestion {
  id: string;
  text: string;
  paper: string;
  subject: string;
  marks: number;
  year?: number;
  source?: string;
  excerpt?: string;
  url?: string;
  page?: number;
  isDrive?: boolean;
  isLegacyVision?: boolean;
}

export interface PracticeSubjectsMeta {
  papers: string[];
  subjects: Array<{ name: string; paper: string; count: number }>;
  pyqYears: number[];
  essayCount: number;
  sociologyCount: number;
}

export interface BrainstormOutline {
  intro: string;
  dimensions: string;
  examples: string;
  conclusion: string;
  notes: string;
}

export interface MockSessionQuestionResult {
  question: PracticeQuestion;
  status: 'attempted' | 'flagged' | 'skipped';
  secondsSpent: number;
  outline: BrainstormOutline;
}

export interface MockSessionRecord {
  id: string;
  title: string;
  testType: PracticeTestType | 'custom';
  modes: StudyMode[];
  pace: StudyPace;
  createdAt: string;
  estimatedSeconds: number;
  actualSeconds: number;
  attemptedCount: number;
  flaggedCount: number;
  skippedCount: number;
  items: MockSessionQuestionResult[];
}

