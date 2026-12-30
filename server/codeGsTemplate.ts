/**
 * Generates the Google Apps Script (Code.gs) backend for CivilsAtlas progress sync.
 * Users deploy this in a Google Sheet (Extensions -> Apps Script -> Deploy -> Web app).
 */
export function buildCodeGs(): string {
  return `/**
 * CivilsAtlas — Google Sheets Progress Sync Backend (Code.gs)
 * --------------------------------------------------------------------------
 * Setup (2 minutes):
 * 1. Open a new Google Sheet (e.g. "CivilsAtlas Progress").
 * 2. Go to Extensions -> Apps Script.
 * 3. Delete any sample code in Code.gs and paste this entire file.
 * 4. (Recommended) Set a private sync token:
 *    Project Settings (gear icon) -> Script Properties -> Add script property:
 *      Property: SYNC_TOKEN
 *      Value:    <your-random-secret-passphrase>
 *    (If you skip this, anyone with your Web App URL can read/write sync data.)
 * 5. Click Deploy -> New deployment -> Select type: Web app
 *    - Description: CivilsAtlas Sync
 *    - Execute as:  Me
 *    - Who has access: Anyone
 * 6. Authorize permissions when prompted, then copy the Web App URL (ends in /exec).
 * 7. In CivilsAtlas -> Menu -> Save & Sync Progress, paste the /exec URL and token,
 *    then click "Test Connection" and "Push Progress".
 *
 * Tabs created automatically on first save:
 * - Dashboard       : Completion overview (counts by status, module, time practiced, queue)
 * - MarkedItems     : Readable log of all marked booklets & questions (Module, Title, Status, Date, Link)
 * - MockHistory     : Saved mock tests & brainstorm sessions with completion % and time spent
 * - BrainstormNotes : All written intro / dimensions / examples / conclusion / notes outlines
 * - StudyQueue      : Currently selected study queue questions with marks & links
 * - GSBankProgress  : Entries from the GS Bank tracker (upsc-progress)
 * - SyncChunks      : Full lossless JSON backup (handles large data past Sheets' 50k cell limit)
 */

var CHUNK_SIZE = 45000; // safely below Google Sheets' 50,000-character cell limit
var MAX_PAYLOAD_BYTES = 2 * 1024 * 1024; // 2 MB cap
var SHEET_DASHBOARD = 'Dashboard';
var SHEET_MARKED = 'MarkedItems';
var SHEET_MOCKS = 'MockHistory';
var SHEET_BRAINSTORM = 'BrainstormNotes';
var SHEET_QUEUE = 'StudyQueue';
var SHEET_GS = 'GSBankProgress';
var SHEET_CHUNKS = 'SyncChunks';

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getExpectedToken() {
  try {
    return String(PropertiesService.getScriptProperties().getProperty('SYNC_TOKEN') || '').trim();
  } catch (e) {
    return '';
  }
}

/**
 * Constant-time-style string comparison to avoid trivial timing leaks.
 */
function safeEquals(a, b) {
  var s1 = String(a || '');
  var s2 = String(b || '');
  var maxLen = Math.max(s1.length, s2.length);
  var diff = s1.length ^ s2.length;
  for (var i = 0; i < maxLen; i++) {
    var c1 = i < s1.length ? s1.charCodeAt(i) : 0;
    var c2 = i < s2.length ? s2.charCodeAt(i) : 0;
    diff |= c1 ^ c2;
  }
  return diff === 0;
}

/**
 * Prevent spreadsheet formula injection in human-readable sheet tabs.
 */
function safeCell(val) {
  var s = String(val == null ? '' : val);
  if (s.length > 0) {
    var first = s.charAt(0);
    if (first === '=' || first === '+' || first === '-' || first === '@' || first === '\\t' || first === '\\r') {
      return "'" + s;
    }
  }
  return s.slice(0, 49000);
}

function getOrCreateSheet(ss, name, headers) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  if (sh.getLastRow() === 0 && headers && headers.length) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sh;
}

function styleHeader(sheet, colCount) {
  sheet.setFrozenRows(1);
  var hdr = sheet.getRange(1, 1, 1, colCount);
  hdr.setFontWeight('bold');
  hdr.setBackground('#EEF2F6');
  hdr.setFontColor('#1E293B');
}

function verifyToken(token) {
  var expected = getExpectedToken();
  if (!expected) {
    return { ok: true, tokenConfigured: false };
  }
  if (!safeEquals(String(token || '').trim(), expected)) {
    return { ok: false, tokenConfigured: true };
  }
  return { ok: true, tokenConfigured: true };
}

function readStoredPayload(ss) {
  var sh = ss.getSheetByName(SHEET_CHUNKS);
  if (!sh || sh.getLastRow() < 2) {
    return { data: null, updatedAt: null };
  }
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues();
  rows.sort(function (a, b) {
    return Number(a[0]) - Number(b[0]);
  });
  var parts = [];
  var updatedAt = null;
  for (var i = 0; i < rows.length; i++) {
    parts.push(String(rows[i][1] || ''));
    if (rows[i][2]) updatedAt = String(rows[i][2]);
  }
  var raw = parts.join('');
  if (!raw) return { data: null, updatedAt: updatedAt };
  return { data: JSON.parse(raw), updatedAt: updatedAt };
}

function countObjectKeys(val) {
  return val && typeof val === 'object' && !Array.isArray(val) ? Object.keys(val).length : 0;
}

/**
 * Parses both object entries { s: 'done' | 'review' | 'na' | 'broken', d: 'YYYY-MM-DD' }
 * and legacy plain string entries ('done' / 'review' / 'na' / 'broken').
 */
function parseProgressEntry(val) {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    var st = String(val.s || val.status || '').toLowerCase().trim();
    var dt = String(val.d || val.date || '').trim();
    return { status: st, date: dt };
  }
  var s = String(val || '').toLowerCase().trim();
  if (s === '[object object]') return { status: '', date: '' };
  return { status: s, date: '' };
}

function prettifyUrlLabel(rawUrl) {
  var s = String(rawUrl || '');
  var driveMatch = s.match(/drive\\.google\\.com\\/(?:file\\/d\\/|open\\?id=|uc\\?(?:.*&)?id=)([^/?&#]+)/i);
  if (driveMatch) {
    return 'Google Drive PDF (' + driveMatch[1].slice(0, 10) + '...)';
  }
  var withoutQuery = s.split('#')[0].split('?')[0];
  var parts = withoutQuery.split('/');
  var last = parts[parts.length - 1] || '';
  try {
    last = decodeURIComponent(last);
  } catch (e) {
    // ignore malformed encoding
  }
  var clean = last.replace(/\\.pdf$/i, '').replace(/[-_]+/g, ' ').trim();
  return clean ? clean.slice(0, 110) : s.slice(0, 110);
}

function classifyKey(key, meta) {
  var k = String(key || '');
  var m = meta && typeof meta === 'object' ? meta : null;
  var mod = 'Other';
  var url = m && m.url ? String(m.url) : '';
  var label = m && m.title ? String(m.title) : '';
  var subtitle = m && m.subtitle ? String(m.subtitle) : '';

  if (k.indexOf('ans:') === 0) {
    mod = 'Topper Questions';
    var rawAns = k.slice(4);
    var pMatch = rawAns.match(/#p(\\d+)(?::q[a-z0-9]+)?$/i);
    var baseAns = pMatch ? rawAns.slice(0, -pMatch[0].length) : rawAns;
    var pNum = pMatch ? Number(pMatch[1]) : 0;
    if (!url && /^https?:\\/\\//i.test(baseAns)) url = baseAns;
    if (!label) label = prettifyUrlLabel(baseAns) + (pNum ? ' (p.' + pNum + ')' : '');
  } else if (k.indexOf('copy:') === 0) {
    mod = 'Topper Booklets';
    var rawCopy = k.slice(5);
    if (!url && /^https?:\\/\\//i.test(rawCopy)) url = rawCopy;
    if (!label) label = prettifyUrlLabel(rawCopy);
  } else if (k.indexOf('socq:') === 0) {
    mod = 'Sociology Questions';
    var rawSocQ = k.slice(5);
    var spMatch = rawSocQ.match(/#p(\\d+)(?::q[a-z0-9]+)?$/i);
    var baseSocQ = spMatch ? rawSocQ.slice(0, -spMatch[0].length) : rawSocQ;
    var spNum = spMatch ? Number(spMatch[1]) : 0;
    if (!url && /^https?:\\/\\//i.test(baseSocQ)) url = baseSocQ;
    if (!label) label = prettifyUrlLabel(baseSocQ) + (spNum ? ' (p.' + spNum + ')' : '');
  } else if (k.indexOf('soc:') === 0) {
    mod = 'Sociology Booklets';
    var rawSoc = k.slice(4);
    if (!url && /^https?:\\/\\//i.test(rawSoc)) url = rawSoc;
    if (!label) label = prettifyUrlLabel(rawSoc);
  } else if (k.indexOf('optq:') === 0) {
    mod = 'Optional Questions';
    var rawOptQ = k.slice(5);
    var opMatch = rawOptQ.match(/#p(\\d+)(?::q[a-z0-9]+)?$/i);
    var baseOptQ = opMatch ? rawOptQ.slice(0, -opMatch[0].length) : rawOptQ;
    var opNum = opMatch ? Number(opMatch[1]) : 0;
    if (!url && /^https?:\\/\\//i.test(baseOptQ)) url = baseOptQ;
    if (!label) label = prettifyUrlLabel(baseOptQ) + (opNum ? ' (p.' + opNum + ')' : '');
  } else if (k.indexOf('opt:') === 0) {
    mod = 'Optional Booklets';
    var rawOpt = k.slice(4);
    if (!url && /^https?:\\/\\//i.test(rawOpt)) url = rawOpt;
    if (!label) label = prettifyUrlLabel(rawOpt);
  } else if (k.indexOf('essay-hw:') === 0 || k.indexOf('essay-ty:') === 0 || k.indexOf('essay:') === 0) {
    mod = 'Essay';
    if (!label) {
      var kind = k.indexOf('essay-hw:') === 0 ? 'Handwritten' : (k.indexOf('essay-ty:') === 0 ? 'Typed' : 'Essay');
      label = kind + ' Essay (' + k.split(':').slice(1).join(':') + ')';
    }
  } else if (k.indexOf('mock:') === 0 || k.indexOf('hist:') === 0) {
    mod = 'Mock & Studio';
    if (!label) label = 'Practice question (' + k.split(':').slice(1).join(':').slice(0, 32) + ')';
  } else if (k.indexOf('gs:') === 0 || k.indexOf('gs-') === 0) {
    mod = 'GS Bank';
    if (!label) label = 'GS question (' + k.slice(3).slice(0, 36) + ')';
  } else if (k.indexOf('q:') === 0) {
    var rest = k.slice(2);
    if (/^gs/i.test(rest)) mod = 'GS Bank';
    else if (/^soc/i.test(rest)) mod = 'Sociology Questions';
    else if (/^opt/i.test(rest)) mod = 'Optional Questions';
    else mod = 'Topper Questions';
    if (!label) label = 'Question (' + rest.slice(0, 42) + ')';
  } else if (k.indexOf('topper:') === 0) {
    mod = 'Topper Booklets';
    if (!label) label = k.slice(7).replace(/[-_]+/g, ' ');
  } else if (k.indexOf('link:') === 0) {
    mod = 'Other';
    var rawLink = k.slice(5);
    if (!url && /^https?:\\/\\//i.test(rawLink)) url = rawLink;
    if (!label) label = prettifyUrlLabel(rawLink);
  } else if (/^https?:\\/\\//i.test(k)) {
    mod = 'Topper Booklets';
    if (!url) url = k;
    if (!label) label = prettifyUrlLabel(k);
  } else {
    if (/^gs/i.test(k)) mod = 'GS Bank';
    else if (/^socq/i.test(k)) mod = 'Sociology Questions';
    else if (/^soc/i.test(k)) mod = 'Sociology Booklets';
    else if (/^optq/i.test(k)) mod = 'Optional Questions';
    else if (/^opt/i.test(k)) mod = 'Optional Booklets';
    if (!label) label = k.slice(0, 90);
  }

  return { module: mod, label: label || k, subtitle: subtitle, url: url };
}

function writeReadableTabs(ss, payload, nowIso) {
  var toppers = payload['upsc-toppers-progress'];
  var progressMeta = payload['civilsatlas-progress-meta-v1'];
  if (!progressMeta || typeof progressMeta !== 'object' || Array.isArray(progressMeta)) {
    progressMeta = {};
  }
  var gs = payload['upsc-progress'];
  var queue = Array.isArray(payload['civilsatlas-study-queue-v1']) ? payload['civilsatlas-study-queue-v1'] : [];
  var history = Array.isArray(payload['civilsatlas-mock-history-v1']) ? payload['civilsatlas-mock-history-v1'] : [];
  var topics = Array.isArray(payload['civilsatlas-selected-topics-v1']) ? payload['civilsatlas-selected-topics-v1'] : [];

  var prelimsKeys = 0;
  var socKeys = 0;
  var allKeys = Object.keys(payload);
  for (var i = 0; i < allKeys.length; i++) {
    if (allKeys[i].indexOf('pre-') === 0) prelimsKeys++;
    if (allKeys[i].indexOf('soc-') === 0) socKeys++;
  }

  var doneCount = 0;
  var reviewCount = 0;
  var naCount = 0;
  var brokenCount = 0;
  var modCounts = {
    'Topper Questions': { done: 0, review: 0, na: 0, broken: 0 },
    'Topper Booklets': { done: 0, review: 0, na: 0, broken: 0 },
    'Optional Questions': { done: 0, review: 0, na: 0, broken: 0 },
    'Optional Booklets': { done: 0, review: 0, na: 0, broken: 0 },
    'Sociology Questions': { done: 0, review: 0, na: 0, broken: 0 },
    'Sociology Booklets': { done: 0, review: 0, na: 0, broken: 0 },
    'GS Bank': { done: 0, review: 0, na: 0, broken: 0 },
    'Essay': { done: 0, review: 0, na: 0, broken: 0 },
    'Mock & Studio': { done: 0, review: 0, na: 0, broken: 0 },
    'Other': { done: 0, review: 0, na: 0, broken: 0 }
  };
  var markedRows = [];

  if (toppers && typeof toppers === 'object' && !Array.isArray(toppers)) {
    var tKeys = Object.keys(toppers);
    for (var t = 0; t < tKeys.length; t++) {
      var k = tKeys[t];
      var parsed = parseProgressEntry(toppers[k]);
      if (!parsed.status) continue;
      var info = classifyKey(k, progressMeta[k]);
      var bucket = modCounts[info.module] || modCounts['Other'];
      if (parsed.status === 'done') {
        doneCount++;
        bucket.done++;
      } else if (parsed.status === 'review') {
        reviewCount++;
        bucket.review++;
      } else if (parsed.status === 'na') {
        naCount++;
        bucket.na++;
      } else if (parsed.status === 'broken') {
        brokenCount++;
        bucket.broken++;
      }
      markedRows.push([
        safeCell(info.module),
        safeCell(info.label),
        safeCell(info.subtitle),
        safeCell(parsed.status),
        safeCell(parsed.date || nowIso.slice(0, 10)),
        safeCell(info.url),
        safeCell(k)
      ]);
    }
  }
  // Most recent date first
  markedRows.sort(function (a, b) {
    return String(b[4]).localeCompare(String(a[4]));
  });

  // Compute mock history totals & brainstorm note rows
  var totalActualSeconds = 0;
  var totalAttempted = 0;
  var totalMockQuestions = 0;
  var brainstormRows = [];
  var mockRows = history.slice(0, 250).map(function (item) {
    var modes = Array.isArray(item.modes) ? item.modes.join(', ') : '';
    var items = Array.isArray(item.items) ? item.items : [];
    var qCount = items.length;
    var attempted = Number(item.attemptedCount || 0);
    var flagged = Number(item.flaggedCount || 0);
    var skipped = Number(item.skippedCount || Math.max(0, qCount - attempted));
    var actualSec = Number(item.actualSeconds || 0);
    var estSec = Number(item.estimatedSeconds || 0);
    var pct = qCount > 0 ? Math.round((attempted / qCount) * 100) : 0;

    totalActualSeconds += actualSec;
    totalAttempted += attempted;
    totalMockQuestions += qCount;

    for (var qi = 0; qi < items.length; qi++) {
      var it = items[qi];
      var q = it && it.question ? it.question : {};
      var o = it && it.outline ? it.outline : {};
      var hasNote = !!(o.intro || o.dimensions || o.examples || o.conclusion || o.notes);
      if (hasNote && brainstormRows.length < 3000) {
        brainstormRows.push([
          safeCell(String(item.createdAt || '').slice(0, 10)),
          safeCell(item.title || 'Practice Session'),
          safeCell(q.paper || ''),
          safeCell(q.subject || ''),
          Number(q.marks || 0),
          safeCell(q.text || ''),
          safeCell(it.status || ''),
          Number(it.secondsSpent || 0),
          safeCell(o.intro || ''),
          safeCell(o.dimensions || ''),
          safeCell(o.examples || ''),
          safeCell(o.conclusion || ''),
          safeCell(o.notes || '')
        ]);
      }
    }

    return [
      safeCell(String(item.createdAt || '').replace('T', ' ').slice(0, 16)),
      safeCell(item.title || 'Practice Session'),
      safeCell(item.testType || ''),
      safeCell(modes),
      safeCell(item.pace || ''),
      qCount,
      attempted,
      flagged,
      skipped,
      pct + '%',
      Math.round((actualSec / 60) * 10) / 10,
      Math.round((estSec / 60) * 10) / 10
    ];
  });

  // 1. Dashboard tab (always clear, human-readable overview)
  var dash = getOrCreateSheet(ss, SHEET_DASHBOARD, ['CivilsAtlas Progress Overview', 'Value', 'Details', '', '']);
  dash.clearContents();
  var dashRows = [
    ['CivilsAtlas Progress Overview', 'Value', 'Details', '', ''],
    ['Last Synced', nowIso.replace('T', ' ').slice(0, 19) + ' UTC', 'Pulled automatically across devices', '', ''],
    ['Total Marked Items', doneCount + reviewCount + naCount + brokenCount, doneCount + ' done, ' + reviewCount + ' in review, ' + naCount + ' Q N/A, ' + brokenCount + ' broken PDF', '', ''],
    ['Completed (Done)', doneCount, 'Across all CivilsAtlas modules', '', ''],
    ['Marked for Review', reviewCount, 'Needs revision / revisit', '', ''],
    ['Question Not Attempted (N/A)', naCount, 'Specific question not attempted by topper', '', ''],
    ['Broken PDF Links', brokenCount, 'Entire PDF link not working', '', ''],
    ['Saved Mock / Brainstorm Sessions', history.length, totalAttempted + ' of ' + totalMockQuestions + ' questions attempted', '', ''],
    ['Total Practice Time', (Math.round((totalActualSeconds / 60) * 10) / 10) + ' min', (Math.round((totalActualSeconds / 3600) * 100) / 100) + ' hours logged', '', ''],
    ['Brainstorm Outlines Saved', brainstormRows.length, 'Full notes inside BrainstormNotes tab', '', ''],
    ['Study Queue Selected Questions', queue.length, 'Listed inside StudyQueue tab', '', ''],
    ['Selected Syllabus Topics', topics.length, 'Topics selected in Mock & Brainstorm Studio', '', ''],
    ['GS Bank Local Entries', countObjectKeys(gs), 'Listed inside GSBankProgress tab', '', ''],
    ['Prelims Keys Synced', prelimsKeys, 'Saved Prelims module entries', '', ''],
    ['Sociology Extra Keys Synced', socKeys, 'Saved Sociology module preferences', '', ''],
    ['', '', '', '', ''],
    ['Module Breakdown', 'Done', 'In Review', 'Q N/A', 'Broken PDF']
  ];
  var modOrder = ['Topper Questions', 'Topper Booklets', 'Optional Questions', 'Optional Booklets', 'Sociology Questions', 'Sociology Booklets', 'GS Bank', 'Essay', 'Mock & Studio', 'Other'];
  for (var mi = 0; mi < modOrder.length; mi++) {
    var mName = modOrder[mi];
    dashRows.push([mName, modCounts[mName].done, modCounts[mName].review, modCounts[mName].na, modCounts[mName].broken]);
  }
  dash.getRange(1, 1, dashRows.length, 5).setValues(dashRows);
  styleHeader(dash, 5);
  dash.getRange(17, 1, 1, 5).setFontWeight('bold').setBackground('#EEF2F6');
  dash.setColumnWidth(1, 260);
  dash.setColumnWidth(2, 160);
  dash.setColumnWidth(3, 300);
  dash.setColumnWidth(4, 110);
  dash.setColumnWidth(5, 110);
  try {
    ss.setActiveSheet(dash);
    ss.moveActiveSheet(1);
  } catch (e) {
    // ignore reorder errors
  }

  // 2. MarkedItems tab
  var markedHeaders = ['Module', 'Title / Booklet / Question', 'Details', 'Status', 'Date Marked', 'URL', 'Key'];
  var markedSheet = getOrCreateSheet(ss, SHEET_MARKED, markedHeaders);
  markedSheet.clearContents();
  markedSheet.getRange(1, 1, 1, markedHeaders.length).setValues([markedHeaders]);
  styleHeader(markedSheet, markedHeaders.length);
  if (markedRows.length > 0) {
    var limitedMarked = markedRows.slice(0, 5000);
    markedSheet.getRange(2, 1, limitedMarked.length, markedHeaders.length).setValues(limitedMarked);
  }
  markedSheet.setColumnWidth(1, 120);
  markedSheet.setColumnWidth(2, 340);
  markedSheet.setColumnWidth(3, 220);
  markedSheet.setColumnWidth(4, 90);
  markedSheet.setColumnWidth(5, 110);
  markedSheet.setColumnWidth(6, 260);
  markedSheet.setColumnWidth(7, 220);

  // 3. MockHistory tab
  var mockHeaders = ['Date', 'Title', 'Type', 'Modes', 'Pace', 'Questions', 'Attempted', 'Flagged', 'Skipped', 'Completion', 'Actual Min', 'Est Min'];
  var mockSheet = getOrCreateSheet(ss, SHEET_MOCKS, mockHeaders);
  mockSheet.clearContents();
  mockSheet.getRange(1, 1, 1, mockHeaders.length).setValues([mockHeaders]);
  styleHeader(mockSheet, mockHeaders.length);
  if (mockRows.length > 0) {
    mockSheet.getRange(2, 1, mockRows.length, mockHeaders.length).setValues(mockRows);
  }

  // 4. BrainstormNotes tab
  var noteHeaders = ['Date', 'Session', 'Paper', 'Subject', 'Marks', 'Question', 'Status', 'Sec Spent', 'Intro', 'Dimensions', 'Examples', 'Conclusion', 'Notes'];
  var noteSheet = getOrCreateSheet(ss, SHEET_BRAINSTORM, noteHeaders);
  noteSheet.clearContents();
  noteSheet.getRange(1, 1, 1, noteHeaders.length).setValues([noteHeaders]);
  styleHeader(noteSheet, noteHeaders.length);
  if (brainstormRows.length > 0) {
    noteSheet.getRange(2, 1, brainstormRows.length, noteHeaders.length).setValues(brainstormRows);
  }

  // 5. StudyQueue tab
  var qHeaders = ['Paper', 'Subject', 'Marks', 'Year', 'Question', 'Source', 'Page', 'URL'];
  var qSheet = getOrCreateSheet(ss, SHEET_QUEUE, qHeaders);
  qSheet.clearContents();
  qSheet.getRange(1, 1, 1, qHeaders.length).setValues([qHeaders]);
  styleHeader(qSheet, qHeaders.length);
  if (queue.length > 0) {
    var qRows = queue.slice(0, 1000).map(function (q) {
      return [
        safeCell(q.paper || ''),
        safeCell(q.subject || ''),
        Number(q.marks || 0),
        safeCell(q.year || ''),
        safeCell(q.text || ''),
        safeCell(q.source || ''),
        safeCell(q.page || ''),
        safeCell(q.url || '')
      ];
    });
    qSheet.getRange(2, 1, qRows.length, qHeaders.length).setValues(qRows);
  }

  // 6. GSBankProgress tab
  var gsHeaders = ['Key', 'Value / Status'];
  var gsSheet = getOrCreateSheet(ss, SHEET_GS, gsHeaders);
  gsSheet.clearContents();
  gsSheet.getRange(1, 1, 1, 2).setValues([gsHeaders]);
  styleHeader(gsSheet, 2);
  if (gs && typeof gs === 'object' && !Array.isArray(gs)) {
    var gsKeys = Object.keys(gs);
    if (gsKeys.length > 0) {
      var gsRows = gsKeys.slice(0, 5000).map(function (gk) {
        var gv = gs[gk];
        var txt = (gv && typeof gv === 'object') ? JSON.stringify(gv) : String(gv == null ? '' : gv);
        return [safeCell(gk), safeCell(txt)];
      });
      gsSheet.getRange(2, 1, gsRows.length, 2).setValues(gsRows);
    }
  }
}

function savePayload(ss, payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return jsonResponse({ ok: false, error: 'Invalid progress payload object.' });
  }
  var serialized = JSON.stringify(payload);
  if (serialized.length > MAX_PAYLOAD_BYTES) {
    return jsonResponse({ ok: false, error: 'Progress payload exceeds 2 MB limit.' });
  }

  var nowIso = new Date().toISOString();
  var chunkSheet = getOrCreateSheet(ss, SHEET_CHUNKS, ['ChunkIndex', 'PayloadJson', 'UpdatedAt', 'TotalChars']);
  var rows = [];
  for (var i = 0; i < serialized.length; i += CHUNK_SIZE) {
    rows.push([
      Math.floor(i / CHUNK_SIZE),
      serialized.slice(i, i + CHUNK_SIZE),
      nowIso,
      serialized.length
    ]);
  }
  if (rows.length === 0) {
    rows.push([0, '{}', nowIso, 2]);
  }

  chunkSheet.clearContents();
  chunkSheet.getRange(1, 1, 1, 4).setValues([['ChunkIndex', 'PayloadJson', 'UpdatedAt', 'TotalChars']]);
  styleHeader(chunkSheet, 4);
  chunkSheet.getRange(2, 1, rows.length, 4).setValues(rows);

  writeReadableTabs(ss, payload, nowIso);

  var toppers = payload['upsc-toppers-progress'];
  var doneCount = 0;
  var reviewCount = 0;
  var naCount = 0;
  var brokenCount = 0;
  if (toppers && typeof toppers === 'object' && !Array.isArray(toppers)) {
    var keys = Object.keys(toppers);
    for (var k = 0; k < keys.length; k++) {
      var st = parseProgressEntry(toppers[keys[k]]).status;
      if (st === 'done') doneCount++;
      else if (st === 'review') reviewCount++;
      else if (st === 'na') naCount++;
      else if (st === 'broken') brokenCount++;
    }
  }

  return jsonResponse({
    ok: true,
    updatedAt: nowIso,
    chunks: rows.length,
    bytes: serialized.length,
    doneCount: doneCount,
    reviewCount: reviewCount,
    naCount: naCount,
    brokenCount: brokenCount,
    topperCount: doneCount + reviewCount + naCount + brokenCount,
    mockCount: Array.isArray(payload['civilsatlas-mock-history-v1']) ? payload['civilsatlas-mock-history-v1'].length : 0,
    queueCount: Array.isArray(payload['civilsatlas-study-queue-v1']) ? payload['civilsatlas-study-queue-v1'].length : 0
  });
}

function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  var action = String(params.action || 'ping').toLowerCase();
  var auth = verifyToken(params.token);

  if (action === 'ping') {
    return jsonResponse({
      ok: auth.ok,
      service: 'CivilsAtlas Progress Sync',
      tokenConfigured: auth.tokenConfigured,
      error: auth.ok ? undefined : 'Invalid sync token.'
    });
  }

  if (!auth.ok) {
    return jsonResponse({ ok: false, error: 'Invalid sync token.' });
  }

  if (action === 'load') {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var stored = readStoredPayload(ss);
    return jsonResponse({
      ok: true,
      updatedAt: stored.updatedAt,
      data: stored.data || {}
    });
  }

  return jsonResponse({ ok: false, error: 'Unsupported action. Use ping, load, or save.' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (err) {
    return jsonResponse({ ok: false, error: 'Another sync is currently running. Please retry in a moment.' });
  }

  try {
    var rawBody = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : '';
    if (!rawBody) {
      return jsonResponse({ ok: false, error: 'Empty request body.' });
    }
    var body;
    try {
      body = JSON.parse(rawBody);
    } catch (parseErr) {
      return jsonResponse({ ok: false, error: 'Request body must be valid JSON.' });
    }

    var action = String(body.action || 'save').toLowerCase();
    var auth = verifyToken(body.token);

    if (action === 'ping') {
      return jsonResponse({
        ok: auth.ok,
        service: 'CivilsAtlas Progress Sync',
        tokenConfigured: auth.tokenConfigured,
        error: auth.ok ? undefined : 'Invalid sync token.'
      });
    }

    if (!auth.ok) {
      return jsonResponse({ ok: false, error: 'Invalid sync token.' });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (action === 'load') {
      var stored = readStoredPayload(ss);
      return jsonResponse({
        ok: true,
        updatedAt: stored.updatedAt,
        data: stored.data || {}
      });
    }

    if (action === 'save') {
      return savePayload(ss, body.data || body.progress);
    }

    return jsonResponse({ ok: false, error: 'Unsupported action. Use ping, load, or save.' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (releaseErr) {
      // ignore
    }
  }
}
`;
}

export function buildProductionDockerfile(): string {
  return `FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-server ./dist-server
COPY --from=builder /app/server/vision-map.json ./server/vision-map.json
COPY --from=builder /app/server/vision-tac.json ./server/vision-tac.json

EXPOSE 3000
CMD ["npm", "start"]
`;
}

export function buildProductionDockerignore(): string {
  return `node_modules
.cache
.git
.env
.env.*
!.env.example
*.log
.DS_Store
`;
}

export function buildProductionDeployMd(): string {
  return `# CivilsAtlas — Production Deployment & Google Sheets Sync Guide

This package contains the complete **CivilsAtlas** full-stack application (React + Vite frontend, Express server with SSRF-safe PDF proxy, bundled VisionIAS link map, and Google Apps Script \`Code.gs\` progress sync backend).

---

## 1. Quick Local / VPS Deployment (Node.js 20+)

\`\`\`bash
npm install
npm run build
NODE_ENV=production PORT=3000 npm start
\`\`\`

Open \`http://localhost:3000\`.
On first boot, the server downloads and caches the public JSON datasets under \`.cache/beprep-data/\`.

---

## 2. Docker / Cloud Run / Railway / Render / Fly.io

A ready-to-use multi-stage \`Dockerfile\` and \`.dockerignore\` are included.

### Build & Run Locally with Docker
\`\`\`bash
docker build -t civilsatlas .
docker run -p 3000:3000 civilsatlas
\`\`\`

### Google Cloud Run
\`\`\`bash
gcloud run deploy civilsatlas \\
  --source . \\
  --region asia-southeast1 \\
  --allow-unauthenticated \\
  --port 3000 \\
  --set-env-vars NODE_ENV=production
\`\`\`

### Environment Variables
| Variable | Default | Description |
| --- | --- | --- |
| \`PORT\` | \`3000\` | HTTP port to bind on \`0.0.0.0\` |
| \`NODE_ENV\` | \`production\` | Disables dev-only export routes and serves built \`dist/\` |
| \`ENABLE_REPO_EXPORT\` | *(unset)* | Keep unset or \`false\` in production so repo/production zip downloads stay hidden |

---

## 3. Set Up Google Sheets Progress Sync (\`Code.gs\`)

CivilsAtlas syncs **all** progress automatically across devices via your own Google Sheet (zero database cost, zero third-party login):
- Toppers marked questions (\`upsc-toppers-progress\`)
- GS Bank progress (\`upsc-progress\`)
- Study queue (\`civilsatlas-study-queue-v1\`)
- Saved mock tests & brainstorm outlines (\`civilsatlas-mock-history-v1\`)
- Selected syllabus topics (\`civilsatlas-selected-topics-v1\`)
- Prelims & Sociology local progress keys (\`pre-*\`, \`soc-*\`)

### Steps
1. Create a new Google Sheet (e.g., **CivilsAtlas Progress**).
2. Click **Extensions → Apps Script**.
3. Replace the contents of \`Code.gs\` with the included **\`Code.gs\`** file and save.
4. *(Recommended)* Click **Project Settings (gear icon) → Script Properties → Add script property**:
   - **Property**: \`SYNC_TOKEN\`
   - **Value**: a private passphrase you choose
5. Click **Deploy → New deployment → Select type: Web app**:
   - **Execute as**: \`Me\`
   - **Who has access**: \`Anyone\`
6. Authorize permissions when prompted and copy the **Web App URL** (ends with \`/exec\`).
7. Open **CivilsAtlas → Menu (☰) → Save & Sync Progress**, paste the \`/exec\` URL and your \`SYNC_TOKEN\`, click **Test Connection**, and then **Push Progress**.

Four tabs are created automatically on your first save: \`SyncChunks\`, \`SyncSummary\`, \`MockHistory\`, and \`TopperStatus\`.

---

## 4. Security Notes Included
- \`node_modules/\`, \`.env\`, \`.git/\`, and \`.cache/\` are intentionally excluded from this archive.
- Repo/production export endpoints (\`/api/download-production.zip\`, \`/api/download-v2-repo.zip\`, \`/api/fixed-toppers.html\`) return \`404\` when \`NODE_ENV=production\` unless you explicitly set \`ENABLE_REPO_EXPORT=true\`.
- \`Code.gs\` uses chunked cell storage (45,000 chars/row), \`LockService\` concurrency locking, constant-time token comparison, and formula-injection escaping on human-readable tabs.
`;
}
