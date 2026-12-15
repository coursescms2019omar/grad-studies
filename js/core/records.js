// Shared record helpers used by Apps Script and by the demo API.
var _REC = (typeof require !== 'undefined' && typeof module !== 'undefined')
  ? Object.assign({}, require('./status.js'), require('./timeline.js'))
  : { deriveStatus: deriveStatus, computeTimeline: computeTimeline };

var NUMERIC_SETTINGS = ['red_months', 'yellow_months', 'minister_months'];

function settingsFromRows(rows) {
  var s = { years: {} };
  (rows || []).forEach(function (r) {
    var k = String(r.key || '').trim(), v = r.value;
    if (!k) return;
    if (k.indexOf('years_') === 0) s.years[k.slice(6)] = Number(v);
    else s[k] = NUMERIC_SETTINGS.indexOf(k) >= 0 ? Number(v) : String(v == null ? '' : v);
  });
  return s;
}

function recompute(student, rel, settings, todayIso) {
  var status = _REC.deriveStatus(student, rel.courses, rel.exams, rel.research, todayIso);
  var t = _REC.computeTimeline(Object.assign({}, student, { status: status }), rel.extensions, rel.events, settings, todayIso);
  return { status: status, original_end: t.originalEnd, ext_months: t.extMonths, postpone_months: t.postponeMonths,
    current_end: t.currentEnd, special_case: t.needsMinisterException ? 'نعم' : '' };
}

function nextCourseAttempt(student, courses) {
  if (!courses || !courses.length) return 1;
  var last = courses.reduce(function (a, b) { return Number(b.attempt) >= Number(a.attempt) ? b : a; });
  var failed = last.round2 === 'راسب' || last.course1 === 'راسب' || last.course2 === 'راسب';
  return student.continuity === 'نعم' && failed ? Number(last.attempt) + 1 : Number(last.attempt);
}

// The «القوائم» sheet holds one row per value; spec_exact rows carry their department in parent.
function listsToRows(obj) {
  var rows = [];
  Object.keys(obj || {}).forEach(function (k) {
    var v = obj[k];
    if (Array.isArray(v)) v.forEach(function (x) { rows.push({ list: k, value: x, parent: '' }); });
    else Object.keys(v).forEach(function (p) { v[p].forEach(function (x) { rows.push({ list: k, value: x, parent: p }); }); });
  });
  return rows;
}
function listsFromRows(rows) {
  var out = {};
  (rows || []).forEach(function (r) {
    var k = String(r.list || '').trim(), v = String(r.value || '').trim(), p = String(r.parent || '').trim();
    if (!k || !v) return;
    if (p) { out[k] = out[k] && !Array.isArray(out[k]) ? out[k] : {}; (out[k][p] = out[k][p] || []).push(v); }
    else (out[k] = out[k] || []).push(v);
  });
  return out;
}

var POSTPONE_MONTHS = { 'كورس': 6, 'سنة': 12 };

function applyEvent(student, ev) {
  var s = ev.new_status;
  if (s === 'مؤجل') return { patch: { status: 'مؤجل', stage_before_postpone: student.status }, postpone_months: POSTPONE_MONTHS[ev.postpone_type] || 0 };
  if (s === 'عودة من التأجيل') return { patch: { status: student.stage_before_postpone || 'مرحلة الكورسات', stage_before_postpone: '' }, postpone_months: 0 };
  if (s === 'عائد بالاستمرارية') return { patch: { status: 'مرحلة الكورسات', continuity: 'نعم', continuity_order: ev.order_no || '',
    continuity_order_date: ev.order_date || '' }, postpone_months: 0 };
  return { patch: { status: s }, postpone_months: 0 };
}

// Failed the second round and nothing decided yet: the office must choose ترقين (end of the relationship) or a return
// with continuity (عائد بالاستمرارية) with a mandatory extension. Events are in the order they were recorded.
var COURSE_FAIL_REASON = 'رسوب في الدور الثاني', EXAM_FAIL_REASON = 'رسوب في الامتحان الشامل مرتين';
// What the automatic ترقين waits for: 'courses' (failed round 2: ترقين or a return with a mandatory extension) or
// 'exam' (failed the comprehensive exam twice: a mandatory return on the first start, no extension). null = nothing pending.
function pendingDecisionKind(student, events) {
  if (!student || student.status !== 'مرقّن قيده') return null;
  var last = (events || []).filter(function (e) { return e.student_id === undefined || e.student_id === student.id; }).slice(-1)[0];
  if (!last || last.new_status !== 'مرقّن قيده') return null;
  return last.reason === COURSE_FAIL_REASON ? 'courses' : last.reason === EXAM_FAIL_REASON ? 'exam' : null;
}
function pendingFailDecision(student, events) { return !!pendingDecisionKind(student, events); }

// Two exam attempts per cycle; every automatic ترقين for the exam closes a cycle of two, and a return opens a new one.
var MAX_EXAM_ATTEMPTS = 2;
function examAttemptsLeft(student, exams, events) {
  var mine = function (e) { return e.student_id === undefined || e.student_id === student.id; };
  var cycles = (events || []).filter(function (e) { return mine(e) && e.new_status === 'مرقّن قيده' && e.reason === EXAM_FAIL_REASON; }).length;
  var used = (exams || []).filter(mine).length - MAX_EXAM_ATTEMPTS * cycles;
  return Math.max(0, MAX_EXAM_ATTEMPTS - Math.max(0, used));
}

// Final grade after the defense (registration unit's sheet): units of the courses and of the thesis, by degree;
// a PhD in mathematics weighs the courses more. The courses average is entered as one number.
function gradeRule(student) {
  if (student.degree === 'دكتوراه') return student.dept === 'الرياضيات' ? { courses: 28, thesis: 32, total: 60 } : { courses: 24, thesis: 36, total: 60 };
  return { courses: 24, thesis: 12, total: 36 };
}
// A grade as typed: Arabic or Latin digits, «٫» «,» or «.» as the decimal mark. Empty → null, not a number → NaN.
function parseGrade(v) {
  if (v === null || v === undefined) return null;
  var s = String(v).trim().replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/[٫,]/g, '.');
  if (!s) return null;
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}
// (courses average × courses units + thesis grade × thesis units) ÷ total units, with three decimals; '' until both are in.
function finalGrade(student, coursesAvg, thesisGrade) {
  var c = parseGrade(coursesAvg), t = parseGrade(thesisGrade);
  if (c === null || t === null || isNaN(c) || isNaN(t)) return '';
  var r = gradeRule(student), x = (c * r.courses + t * r.thesis) / r.total;
  return (Math.round((x + 1e-9) * 1000) / 1000).toFixed(3);
}

// A student may return with continuity twice in all (after a first and a second ترقين for failing); after that only ترقين.
var MAX_CONTINUITY_RETURNS = 2;
function continuityReturnsLeft(student, events) {
  var used = (events || []).filter(function (e) { return (e.student_id === undefined || e.student_id === student.id) && e.new_status === 'عائد بالاستمرارية'; }).length;
  return Math.max(0, MAX_CONTINUITY_RETURNS - used);
}

// The shared password: at least 8 characters, letters and digits together, because the system's address is public.
function strongPassword(p) { p = String(p || ''); return p.length >= 8 && /\d/.test(p) && /[^\d\s]/.test(p); }

if (typeof module !== 'undefined') module.exports = { settingsFromRows, recompute, nextCourseAttempt, applyEvent, POSTPONE_MONTHS, listsToRows, listsFromRows, strongPassword, pendingFailDecision, pendingDecisionKind, examAttemptsLeft, COURSE_FAIL_REASON, EXAM_FAIL_REASON, MAX_EXAM_ATTEMPTS, continuityReturnsLeft, MAX_CONTINUITY_RETURNS, gradeRule, parseGrade, finalGrade };
