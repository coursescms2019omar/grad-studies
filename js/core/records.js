// Shared record helpers used by Apps Script and by the demo API.
var _REC = (typeof require !== 'undefined' && typeof module !== 'undefined')
  ? Object.assign({}, require('./status.js'), require('./timeline.js'), require('./arabic.js'))
  : { deriveStatus: deriveStatus, computeTimeline: computeTimeline, normalizeArabic: normalizeArabic };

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
// The unit's login code: 4 digits typed on the keypad. 1234 is the default (and shown on the demo), so it must be changed;
// one digit four times is the first thing anyone tries.
var DEFAULT_PIN = '1234';
function pinProblem(p) {
  p = String(p == null ? '' : p);
  if (!/^[0-9]{4}$/.test(p)) return 'الرمز 4 أرقام';
  if (p === DEFAULT_PIN) return 'اختر رمزاً غير 1234';
  if (/^(\d)\1{3}$/.test(p)) return 'رمز من رقم واحد مكرر يسهل تخمينه';
  return '';
}

// ---- Defense committees (ست إيمان's work) ----
var DEFENSE_ROLES = ['رئيساً', 'عضواً', 'عضواً ومشرفاً'];
// Members besides the supervisors, as in the unit's three administrative orders (diploma 3, master 4, PhD 6 with one supervisor).
var USUAL_DEFENSE_MEMBERS = { 'دبلوم عالي': 2, 'ماجستير': 3, 'دكتوراه': 5 };
var DEFENSE_HALL = 'قاعة المناقشة في الكلية';
// A name as compared for duplicates: titles before it («د.», «أ.د.», «أ.م.د.», «م.د.», «م.م.») do not count.
function examinerKey(name) { return _REC.normalizeArabic(String(name || '').replace(/^\s*(?:(?:أ|م|د)\.\s*)+/, '')); }
function _exName(db, id) { var e = (db.examiners || []).filter(function (x) { return x.id === id; })[0]; return e ? e.name : id; }

// errors: what stops the save; note: the usual size, said but not enforced. otherIds: the student's other committee.
function committeeCheck(student, members, otherIds, kind, db) {
  var errors = [], note = '', seen = {}, name = function (id) { return db ? _exName(db, id) : id; };
  (members || []).forEach(function (m) { if (seen[m.examiner_id]) errors.push('«' + name(m.examiner_id) + '» مكرر في اللجنة'); seen[m.examiner_id] = 1; });
  (members || []).forEach(function (m) {
    if ((otherIds || []).indexOf(m.examiner_id) >= 0) errors.push('«' + name(m.examiner_id) + '» في ' + (kind === 'استلال' ? 'لجنة المناقشة' : 'لجنة الاستلال') + ' لهذا الطالب، ولا يجوز أن يكون في اللجنتين');
  });
  if (kind === 'استلال') { if (!(members || []).length) errors.unshift('أضف عضواً واحداً على الأقل في لجنة الاستلال'); return { errors: errors, note: '' }; }
  var chairs = members.filter(function (m) { return m.role === 'رئيساً'; }).length, sups = members.filter(function (m) { return m.role === 'عضواً ومشرفاً'; }).length;
  if (chairs !== 1) errors.unshift('اختر رئيساً واحداً للجنة');
  if (!sups) errors.push('أضف المشرف بصفة «عضواً ومشرفاً»');
  var usual = USUAL_DEFENSE_MEMBERS[student.degree];
  if (usual && members.length !== usual + Math.max(sups, 1)) note = 'العدد المعتاد لـ' + student.degree + ' ' + (usual + Math.max(sups, 1)) + ' أعضاء';
  return { errors: errors, note: note };
}

// What clashes with a defense of this student on this date: another master/PhD defense that day (when this one is
// master/PhD), or one of the committee members (examinerIds, else the saved committee) on another committee that day.
// Students no longer studying (withdrawn, transferred, terminated) do not block anyone.
function defenseClashes(db, studentId, date, examinerIds) {
  if (!date) return [];
  var me = db.students.filter(function (s) { return s.id === studentId; })[0], out = [], big = { 'ماجستير': 1, 'دكتوراه': 1 };
  var gone = { 'منسحب': 1, 'منقول': 1, 'مرقّن قيده': 1 };
  var mine = examinerIds || (db.committee || []).filter(function (c) { return c.student_id === studentId && c.kind === 'مناقشة'; }).map(function (c) { return c.examiner_id; });
  (db.research || []).forEach(function (r) {
    if (r.student_id === studentId || r.defense_date !== date) return;
    var other = db.students.filter(function (s) { return s.id === r.student_id; })[0];
    if (!other || gone[other.status]) return;
    if (me && big[me.degree] && big[other.degree]) out.push({ kind: 'day', text: 'يوجد في هذا اليوم مناقشة ' + other.degree + ' للطالب ' + other.name });
    (db.committee || []).forEach(function (c) {
      if (c.student_id === other.id && c.kind === 'مناقشة' && mine.indexOf(c.examiner_id) >= 0)
        out.push({ kind: 'person', text: '«' + _exName(db, c.examiner_id) + '» في لجنة مناقشة ' + other.name + ' في اليوم نفسه' });
    });
  });
  return out;
}

// The file's checklist, in Iman's order; the label is the first thing still missing (or held, once the day has come).
// The defense file starts once the research steps before it are recorded (the dossier carries both evaluations).
function defenseFileBlocked(student, r) {
  r = r || {}; var miss = [];
  if (!r.title || !r.supervisor) miss.push('العنوان والمشرف');
  if (student.thesis_lang === 'إنجليزية' && !r.english_letter_no) miss.push('كتاب الكتابة بالإنجليزية');
  if (!r.lang_delivery_date) miss.push('التسليم للمقيّم اللغوي');
  if (student.degree !== 'دبلوم عالي' && !r.sci_delivery_date) miss.push('التسليم للمقيّم العلمي');
  return miss.length ? 'يبدأ ملف المناقشة بعد تسجيل: ' + miss.join('، ') : '';
}
// What stops step n of the defense file (1 dossier … 6 order) while the step before it is missing; '' when it may be done.
function defenseStepBlocked(n, student, r, committee) {
  r = r || {}; committee = committee || [];
  var defense = committee.filter(function (c) { return c.kind === 'مناقشة'; }), plag = committee.filter(function (c) { return c.kind === 'استلال'; });
  var file = defenseFileBlocked(student, r); if (file) return file;
  if (n >= 2 && !r.dossier_date) return 'سجّل استلام المحضر أولاً';
  if (n >= 3 && committeeCheck(student, defense, [], 'مناقشة').errors.length) return 'سجّل لجنة المناقشة أولاً';
  if (n >= 4 && !plag.length) return 'سجّل لجنة الاستلال أولاً';
  if (n >= 5 && !r.confirmed_at) return 'أشّر تأكيد القسم أولاً';
  if (n >= 6 && !(r.defense_date && r.defense_time)) return 'حدّد موعد المناقشة وساعتها أولاً';
  return '';
}
function defenseStage(student, research, committee, todayIso) {
  var r = research || {}, defense = (committee || []).filter(function (c) { return c.kind === 'مناقشة'; }), plag = (committee || []).filter(function (c) { return c.kind === 'استلال'; });
  // the day has come (or a defense recorded long ago in step 6, with no file): it was held
  if (r.defense_date && r.defense_date <= todayIso) return { key: 'held', label: 'نوقش', done: 6 };
  var steps = [
    ['dossier', 'بانتظار المحضر', !!r.dossier_date],
    ['defense', 'تسجيل لجنة المناقشة', !committeeCheck(student, defense, [], 'مناقشة').errors.length],
    ['plag', 'تسجيل لجنة الاستلال', plag.length > 0],
    ['confirm', 'بانتظار تأكيد القسم', !!r.confirmed_at],
    ['date', 'تحديد الموعد', !!(r.defense_date && r.defense_time)],
    ['order', 'إصدار الأمر الإداري', !!r.defense_order]
  ];
  for (var i = 0; i < steps.length; i++) if (!steps[i][2]) return { key: steps[i][0], label: steps[i][1], done: i };
  return { key: 'issued', label: 'صدر الأمر', done: steps.length };
}

if (typeof module !== 'undefined') module.exports = { defenseFileBlocked, defenseStepBlocked, DEFENSE_ROLES, USUAL_DEFENSE_MEMBERS, DEFENSE_HALL, examinerKey, committeeCheck, defenseClashes, defenseStage, settingsFromRows, recompute, nextCourseAttempt, applyEvent, POSTPONE_MONTHS, listsToRows, listsFromRows, DEFAULT_PIN, pinProblem, pendingFailDecision, pendingDecisionKind, examAttemptsLeft, COURSE_FAIL_REASON, EXAM_FAIL_REASON, MAX_EXAM_ATTEMPTS, continuityReturnsLeft, MAX_CONTINUITY_RETURNS, gradeRule, parseGrade, finalGrade };
