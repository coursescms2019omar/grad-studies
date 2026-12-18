// Every operation of the system on an in-memory copy of the sheets (db = {sheetKey: rows[]}).
// The demo page keeps db in the browser; Apps Script loads it from the Google Sheet and writes the changes back.
// File storage (templates), sessions and tokens stay with each host; everything else lives here once.
var _ACT = (typeof require !== 'undefined' && typeof module !== 'undefined')
  ? Object.assign({}, require('./schema.gen.js'), require('./timeline.js'), require('./arabic.js'), require('./records.js'), require('./status.js'))
  : { SCHEMA: SCHEMA, computeTimeline: computeTimeline, nextExtensionRange: nextExtensionRange, duplicateLevel: duplicateLevel,
      recompute: recompute, nextCourseAttempt: nextCourseAttempt, applyEvent: applyEvent, settingsFromRows: settingsFromRows, listsFromRows: listsFromRows, continuityReturnsLeft: continuityReturnsLeft,
      finalGrade: finalGrade, parseGrade: parseGrade, pendingDecisionKind: pendingDecisionKind, examAttemptsLeft: examAttemptsLeft,
      researchClosedReason: researchClosedReason, EXAM_FAIL_REASON: EXAM_FAIL_REASON, committeeCheck: committeeCheck, defenseClashes: defenseClashes,
      examinerKey: examinerKey, DEFENSE_ROLES: DEFENSE_ROLES, DEFENSE_HALL: DEFENSE_HALL, defenseFileBlocked: defenseFileBlocked };

var RELATED_SHEETS = ['courses', 'exams', 'research', 'extensions', 'events', 'letters', 'committee'];

function _settings(db) { return _ACT.settingsFromRows(db.settings); }
function _rel(db, id) {
  var by = function (k) { return (db[k] || []).filter(function (x) { return x.student_id === id; }); };
  return { courses: by('courses'), exams: by('exams'), research: by('research')[0] || {}, extensions: by('extensions'), events: by('events'), letters: by('letters') };
}
// A defense file: the research must be open, and a graduate's file is closed.
function _defenseStudent(db, id) {
  var s = _find(db, id), rl = _rel(db, s.id), closed = _ACT.researchClosedReason(s, rl.courses, rl.exams);
  if (closed) throw new Error(closed);
  if (s.status === 'خريج') throw new Error('الطالب خريج: ملف مناقشته مغلق');
  return s;
}
// The defense file starts once the research steps before it are recorded (the dossier carries both evaluations).
function _fileOpen(s, r) { var why = _ACT.defenseFileBlocked(s, r); if (why) throw new Error(why); }
var _DEFENSE_KEYS = ['defense_order', 'defense_order_date', 'defense_date', 'defense_time', 'defense_hall'];
// Research steps in order: each needs the one before it recorded, and a step is not emptied while a later one stands.
var _STEP_KEYS = { title: ['title', 'supervisor'], later: ['new_title', 'title_change_order', 'title_change_order_date', 'english_letter_no', 'english_letter_date',
  'lang_evaluator', 'lang_delivery_date', 'sci_evaluator', 'sci_delivery_date', 'sci_grade', 'grad_order', 'grad_order_date'], sci: ['sci_evaluator', 'sci_delivery_date', 'sci_grade'] };
function _stepOrder(s, before, patch, today, fromLetter) {
  var after = Object.assign({}, before, patch), has = function (o, keys) { return keys.some(function (k) { return !!o[k]; }); };
  var touched = function (keys) { return keys.some(function (k) { return k in patch && String(patch[k] || '') !== String(before[k] || ''); }); };
  if (touched(_STEP_KEYS.later.concat(_STEP_KEYS.title)) && has(after, _STEP_KEYS.later) && !(after.title && after.supervisor))
    throw new Error(before.title && before.supervisor ? 'لا يُحذف العنوان أو المشرف وبعدهما خطوات مسجّلة' : 'سجّل العنوان والمشرف أولاً');
  if (touched(_STEP_KEYS.sci.concat(['lang_delivery_date'])) && has(after, _STEP_KEYS.sci) && !after.lang_delivery_date)
    throw new Error(before.lang_delivery_date ? 'لا يُحذف التسليم للمقيّم اللغوي وبعده التقويم العلمي' : 'سجّل التسليم للمقيّم اللغوي أولاً');
  // the language evaluation first; both on the same day is fine
  if (!fromLetter && touched(['sci_delivery_date', 'lang_delivery_date']) && after.sci_delivery_date && after.lang_delivery_date && after.sci_delivery_date < after.lang_delivery_date)
    throw new Error('التسليم للمقيّم العلمي لا يسبق التسليم للمقيّم اللغوي (يجوز في اليوم نفسه)');
  if (touched(['grad_order', 'grad_order_date']) && (after.grad_order || after.grad_order_date) && !(after.defense_date && after.defense_date <= today))
    throw new Error('يُسجَّل أمر التخرج بعد المناقشة');
}
function _researchRow(db, s) { var r = db.research.filter(function (x) { return x.student_id === s.id; })[0]; if (!r) { r = { student_id: s.id }; db.research.push(r); } return r; }
function _exNameA(db, id) { var e = (db.examiners || []).filter(function (x) { return x.id === id; })[0]; return e ? e.name : id; }
// Clashes on the defense day stop the save unless «حفظ رغم التعارض» (allowClash); an accepted clash is kept on the file.
function _clashGate(db, s, r, date, examinerIds, allow, ctx) {
  var c = _ACT.defenseClashes(db, s.id, date, examinerIds);
  if (!c.length) return;
  var text = c.map(function (x) { return x.text; }).join('؛ ');
  if (!allow) throw new Error('تعارض في ' + date + ': ' + text);
  r.clash_note = date + ': ' + text + '، وقُبل في ' + String(ctx.stamp()).slice(0, 10);   // no name on screen: «الموظف المسؤول»
  _audit(db, ctx, 'حفظ رغم التعارض', s.id, text);
}
function _find(db, id) { var s = db.students.filter(function (x) { return x.id === id; })[0]; if (!s) throw new Error('لم يُعثر على الطالب'); return s; }
function _refresh(db, s, ctx) { _grade(db, s); Object.assign(s, _ACT.recompute(s, _rel(db, s.id), _settings(db), ctx.today), { updated_at: ctx.stamp(), updated_by: ctx.user }); }
// The final grade follows the grades, the degree and the department, so it is worked out again on every change.
function _grade(db, s) {
  var r = db.research.filter(function (x) { return x.student_id === s.id; })[0];
  if (r && (r.courses_avg || r.defense_grade || r.final_grade)) r.final_grade = _ACT.finalGrade(s, r.courses_avg, r.defense_grade);
}
function _audit(db, ctx, action, id, details) { db.audit.push({ at: ctx.stamp(), user: ctx.user || '', action: action, student_id: id || '', details: details || '' }); }
function _checkVersion(rec, base) { if (base && rec.updated_at !== base) throw new Error('عدّل زميلك هذا السجل، أعد التحميل'); }
function _title(k) { var c = _ACT.SCHEMA.sheets.students.columns.filter(function (x) { return x[0] === k; })[0]; return c ? c[1] : k; }
function _setting(db, key, value) {
  var r = db.settings.filter(function (x) { return x.key === key; })[0];
  if (r) r.value = value; else db.settings.push({ key: key, value: value });
}
function _demoIds(db) { var r = db.settings.filter(function (x) { return x.key === 'demo_ids'; })[0]; return r && r.value ? String(r.value).split(',').filter(Boolean) : []; }
function _type(db, name) { var t = db.letter_types.filter(function (x) { return x.name === name; })[0]; if (!t) throw new Error('نوع الكتاب غير موجود'); return t; }

function nextStudentId(db, startDate) {
  var y = String(startDate || '').slice(0, 4) || '0000', n = 0;
  db.students.forEach(function (s) { var p = String(s.id).split('-'); if (p[1] === y) n = Math.max(n, Number(p[2]) || 0); });
  return 'GS-' + y + '-' + ('00' + (n + 1)).slice(-3);
}

function studentRow(db, s, today) {
  var r = _rel(db, s.id);
  return { student: s, timeline: _ACT.computeTimeline(s, r.extensions, r.events, _settings(db), today), research: r.research, extensions: r.extensions };
}

function recomputeAll(db, today) {
  var st = _settings(db);
  db.students.forEach(function (s) { _grade(db, s); Object.assign(s, _ACT.recompute(s, _rel(db, s.id), st, today)); });
}


// ---- The browser's copy of the data: one snapshot at login, then the fresh rows each save returns ----
var DATA_SHEETS = ['students'].concat(RELATED_SHEETS);
var CONFIG_SHEETS = ['settings', 'lists', 'synonyms', 'letter_types', 'recipients', 'examiners'];

function localDbFromSnapshot(snap) {
  var db = { users: [], audit: [] };
  DATA_SHEETS.forEach(function (k) { db[k] = (snap.data && snap.data[k]) || []; });
  CONFIG_SHEETS.forEach(function (k) { db[k] = (snap.config && snap.config[k]) || []; });
  return db;
}

function _studentRecords(db, id) {
  var out = {};
  DATA_SHEETS.forEach(function (k) { out[k] = db[k].filter(function (x) { return (k === 'students' ? x.id : x.student_id) === id; }); });
  return out;
}

// What a save sends back so the browser copy stays equal to the sheet.
function freshFor(db, action, a, result) {
  var bulk = { importStudents: 1, clearDemo: 1 }, config = { saveTemplate: 1, addLetterType: 1, updateLetterType: 1, deleteLetterType: 1, setTemplateTags: 1, setSetting: 1, logLetter: 1, saveTemplateMeta: 1, addLetterTypeMeta: 1, saveExaminer: 1, deleteExaminer: 1, importExaminers: 1, saveDefense: 1 };
  if (bulk[action]) return { snapshot: { data: _pick(db, DATA_SHEETS), config: _pick(db, CONFIG_SHEETS) } };
  var ids = [];
  var add = function (id) { if (id && ids.indexOf(id) < 0 && db.students.some(function (s) { return s.id === id; })) ids.push(id); };
  add(a && a.student_id); add(a && a.id); add(result && result.id);
  ((a && a.items) || []).forEach(function (it) { add(it.student_id); });
  var out = { students: ids.map(function (id) { return { id: id, records: _studentRecords(db, id) }; }) };
  if (config[action]) out.config = _pick(db, CONFIG_SHEETS);
  return out;
}
function _pick(db, keys) { var o = {}; keys.forEach(function (k) { o[k] = db[k]; }); return JSON.parse(JSON.stringify(o)); }

function applyFresh(db, fresh) {
  if (!fresh) return db;
  if (fresh.snapshot) { var n = localDbFromSnapshot(fresh.snapshot); Object.keys(n).forEach(function (k) { db[k] = n[k]; }); return db; }
  (fresh.students || []).forEach(function (f) {
    DATA_SHEETS.forEach(function (k) {
      db[k] = db[k].filter(function (x) { return (k === 'students' ? x.id : x.student_id) !== f.id; }).concat(f.records[k] || []);
    });
  });
  if (fresh.config) CONFIG_SHEETS.forEach(function (k) { if (fresh.config[k]) db[k] = fresh.config[k]; });
  return db;
}

function createActions() {
  function newStudent(db, data, ctx) {
    ['name', 'dept', 'degree', 'start_date'].forEach(function (k) { if (!data[k]) throw new Error('حقل مطلوب ناقص: ' + _title(k)); });
    var s = Object.assign({ status: 'مرحلة الكورسات', continuity: '', notes: '' }, data);
    if (!s.spec_general) s.spec_general = s.dept;
    if (!s.spec_exact) s.spec_exact = s.spec_general;
    if (!s.admit_year && s.start_date) { var y = +s.start_date.slice(0, 4); s.admit_year = +s.start_date.slice(5, 7) >= 7 ? y + '/' + (y + 1) : (y - 1) + '/' + y; }
    var dup = db.students.filter(function (x) { return _ACT.duplicateLevel(x, s) === 'exact'; })[0];
    if (dup) throw new Error('الطالب مسجل مسبقاً: ' + dup.id);
    Object.assign(s, { id: nextStudentId(db, s.start_date), created_at: ctx.stamp() });
    s.incomplete = (!s.gender || !s.mother) ? 'نعم' : '';
    db.students.push(s); _refresh(db, s, ctx); _audit(db, ctx, 'إضافة طالب', s.id, s.name);
    return s;
  }

  function pushExtension(db, s, months, orderNo, orderDate, ctx) {
    var r = _rel(db, s.id);
    if ([3, 6, 12].indexOf(months) < 0) throw new Error('مدة التمديد 3 أو 6 أو 12 شهراً فقط');
    var range = _ACT.nextExtensionRange(s, r.extensions, r.events, months, _settings(db));
    if (!range.from) throw new Error('لا يمكن التمديد: تاريخ المباشرة غير مسجل');
    db.extensions.push({ student_id: s.id, seq: r.extensions.length + 1, months: months, from_date: range.from, to_date: range.to, order_no: orderNo || '',
      order_date: orderDate || '', minister_exception: range.needsMinisterException ? 'نعم' : '', entered_at: ctx.stamp(), entered_by: ctx.user });
    return range;
  }

  return {
    // One shared password (checked by the host); the name written in letters and the log comes from the settings.
    writerName: function (db) { return _settings(db).writer_name || 'شعبة الدراسات العليا'; },
    setSetting: function (db, a, ctx) {
      if (['writer_name'].indexOf(a.key) < 0) throw new Error('لا يمكن تغيير هذا الإعداد من هنا');
      var v = String(a.value == null ? '' : a.value).trim(), row = db.settings.filter(function (r) { return r.key === a.key; })[0];
      if (row) row.value = v; else db.settings.push({ key: a.key, value: v });
      _audit(db, ctx, 'تعديل إعداد', '', a.key + ' = ' + v);
      return { key: a.key, value: v };
    },
    bootstrap: function (db, a, ctx) {
      return { settings: _settings(db), lists: _ACT.listsFromRows(db.lists), synonyms: db.synonyms,
        letterTypes: db.letter_types.filter(function (t) { return t.name; }), recipients: db.recipients, today: ctx.today, demoCount: _demoIds(db).length };
    },
    listStudents: function (db, a, ctx) { return db.students.map(function (s) { return studentRow(db, s, ctx.today); }); },
    startup: function (db, a, ctx) { return { boot: this.bootstrap(db, a, ctx), rows: this.listStudents(db, a, ctx) }; },
    // The field names found in several templates at once (read in the browser from files it already keeps).
    setTemplateTags: function (db, a) {
      var n = 0;
      (a.items || []).forEach(function (it) {
        var t = db.letter_types.filter(function (x) { return x.name === it.name; })[0];
        if (t) { t.template_tags = [].concat(it.tags || []).join('، '); n++; }
      });
      return { saved: n };
    },
    snapshot: function (db) { return { data: _pick(db, DATA_SHEETS), config: _pick(db, CONFIG_SHEETS) }; },
    courseSheet: function (db, a, ctx) {
      return db.students.filter(function (s) { return s.status === 'مرحلة الكورسات' || s.status === 'عائد بالاستمرارية'; }).map(function (s) {
        var courses = _rel(db, s.id).courses, att = _ACT.nextCourseAttempt(s, courses);
        var old = courses.filter(function (c) { return Number(c.attempt) === att; })[0] || {};
        return { student: s, attempt: att, current: { course1: old.course1 || '', course2: old.course2 || '', round2: old.round2 || '' } };
      });
    },
    getStudent: function (db, a, ctx) { var s = _find(db, a.id); return Object.assign({ student: s, timeline: studentRow(db, s, ctx.today).timeline }, _rel(db, s.id)); },
    createStudent: function (db, a, ctx) { return newStudent(db, a.student || {}, ctx); },
    importStudents: function (db, a, ctx) { return { added: (a.rows || []).map(function (r) { return newStudent(db, r, ctx).id; }) }; },
    updateStudent: function (db, a, ctx) {
      var s = _find(db, a.id); _checkVersion(s, a.baseUpdatedAt);
      ['name', 'dept', 'degree', 'start_date'].forEach(function (k) { if (k in a.patch && !a.patch[k]) throw new Error('لا يمكن ترك هذا الحقل فارغاً: ' + _title(k)); });
      ['id', 'created_at', 'updated_at', 'updated_by', 'status'].forEach(function (k) { delete a.patch[k]; });
      Object.assign(s, a.patch); s.incomplete = (!s.gender || !s.mother) ? 'نعم' : '';
      _refresh(db, s, ctx); _audit(db, ctx, 'تعديل بيانات', s.id, Object.keys(a.patch).join('، ')); return s;
    },
    saveCourses: function (db, a, ctx) {
      (a.items || []).forEach(function (it) {
        var s = _find(db, it.student_id), r = _rel(db, s.id), att = Number(it.attempt) || _ACT.nextCourseAttempt(s, r.courses);
        // The results come together at the end of the second course: each course ناجح or مكمل; a resit (مكمل) later gets
        // its second round, ناجح or راسب. Failing the second round is the only fail, and it leads to ترقين (see below).
        if (!it.course1 || !it.course2) throw new Error(s.name + ': أدخل نتيجتي الكورسين معاً، فالنتائج تُدخل في نهاية الكورس الثاني');
        if ([it.course1, it.course2].some(function (v) { return v !== 'ناجح' && v !== 'مكمل'; })) throw new Error(s.name + ': نتيجة الكورس ناجح أو مكمل');
        if (it.round2 && it.round2 !== 'ناجح' && it.round2 !== 'راسب') throw new Error(s.name + ': نتيجة الدور الثاني ناجح أو راسب');
        if (it.round2 && !(it.course1 && it.course2 && (it.course1 === 'مكمل' || it.course2 === 'مكمل'))) throw new Error(s.name + ': الدور الثاني بعد إدخال الكورسين، وللمكملين فقط');
        var old = db.courses.filter(function (c) { return c.student_id === s.id && Number(c.attempt) === att; })[0], wasFail = !!old && old.round2 === 'راسب';
        var rec = { student_id: s.id, attempt: att, course1: it.course1 || '', course2: it.course2 || '', round2: it.round2 || '', entered_at: ctx.stamp(), entered_by: ctx.user };
        if (old) Object.assign(old, rec); else db.courses.push(rec);
        if (rec.round2 === 'راسب' && s.status !== 'مرقّن قيده') {
          db.events.push({ student_id: s.id, prev_status: s.status, new_status: 'مرقّن قيده', reason: 'رسوب في الدور الثاني', order_no: '', order_date: '',
            postpone_type: '', postpone_months: 0, entered_at: ctx.stamp(), entered_by: ctx.user });
          s.status = 'مرقّن قيده';
        }
        // A «راسب» entered by mistake and then corrected: the automatic ترقين it caused is withdrawn (only if it is still
        // the student's last status change; a ترقين recorded by hand stays).
        if (wasFail && rec.round2 !== 'راسب' && s.status === 'مرقّن قيده') {
          var evs = db.events.filter(function (e) { return e.student_id === s.id; }), last = evs[evs.length - 1];
          if (last && last.new_status === 'مرقّن قيده' && last.reason === 'رسوب في الدور الثاني') {
            db.events.splice(db.events.indexOf(last), 1); s.status = last.prev_status || 'مرحلة الكورسات';
          }
        }
        _refresh(db, s, ctx); _audit(db, ctx, 'نتائج الكورسات', s.id, [rec.course1, rec.course2, rec.round2].filter(Boolean).join(' / '));
      });
      return { saved: (a.items || []).length };
    },
    // The PhD comprehensive exam (the director's rules): two attempts per cycle after passing the courses. A second «راسب»
    // in the cycle → automatic ترقين that waits for the mandatory return on the first start (see addEvent).
    // With «attempt», the last attempt is corrected (a typo must not force a return); before any return only.
    saveExam: function (db, a, ctx) {
      var s = _find(db, a.student_id), EXAM = _ACT.EXAM_FAIL_REASON;
      var mine = function () { return db.exams.filter(function (e) { return e.student_id === s.id; }); };
      var evs = function () { return db.events.filter(function (e) { return e.student_id === s.id; }); };
      if (s.degree !== 'دكتوراه') throw new Error('الامتحان الشامل لطلبة الدكتوراه فقط');
      if (s.status === 'خريج') throw new Error('الطالب خريج: لا يُعدَّل امتحانه بعد التخرج');
      if (!a.exam_date || !a.result) throw new Error('أدخل تاريخ الامتحان ونتيجته');
      if (a.result !== 'ناجح' && a.result !== 'راسب') throw new Error('نتيجة الامتحان ناجح أو راسب');
      var kind = _ACT.pendingDecisionKind(s, evs()), rec;
      if (a.attempt) {
        var last = mine().reduce(function (x, e) { return !x || Number(e.attempt) > Number(x.attempt) ? e : x; }, null);
        if (!last || Number(a.attempt) !== Number(last.attempt)) throw new Error('يُعدَّل آخر امتحان فقط');
        if (kind !== 'exam' && _ACT.examAttemptsLeft(s, mine(), evs()) === 2) throw new Error('لا يُعدَّل امتحان قبل تسجيل العودة بالاستمرارية');
        rec = Object.assign(last, { exam_date: a.exam_date, result: a.result, entered_at: ctx.stamp(), entered_by: ctx.user });
        if (kind === 'exam' && a.result === 'ناجح') {
          var lastEv = evs().slice(-1)[0];
          db.events.splice(db.events.indexOf(lastEv), 1); s.status = lastEv.prev_status || 'الامتحان الشامل';
        }
      } else {
        if (s.status !== 'الامتحان الشامل') {
          if (mine().some(function (e) { return e.result === 'ناجح'; })) throw new Error('نجح الطالب في الامتحان الشامل');
          if (kind === 'exam') throw new Error('رسب الطالب في المحاولتين: سجّل العودة بالاستمرارية أولاً');
          if (['مرحلة الكورسات', 'عائد بالاستمرارية'].indexOf(s.status) >= 0) throw new Error('يُسجَّل الامتحان الشامل بعد اجتياز الكورسات');
          throw new Error('لا يُسجَّل امتحان والطالب «' + s.status + '»');
        }
        rec = { student_id: s.id, attempt: mine().length + 1, exam_date: a.exam_date, result: a.result, entered_at: ctx.stamp(), entered_by: ctx.user };
        db.exams.push(rec);
      }
      if (rec.result === 'راسب' && s.status !== 'مرقّن قيده' && _ACT.examAttemptsLeft(s, mine(), evs()) === 0) {
        db.events.push({ student_id: s.id, prev_status: s.status, new_status: 'مرقّن قيده', reason: EXAM, order_no: '', order_date: '',
          postpone_type: '', postpone_months: 0, entered_at: ctx.stamp(), entered_by: ctx.user });
        s.status = 'مرقّن قيده';
      }
      _refresh(db, s, ctx); _audit(db, ctx, 'الامتحان الشامل', s.id, (a.attempt ? 'تعديل: ' : '') + a.result); return s;
    },
    saveResearch: function (db, a, ctx) {
      var s = _find(db, a.student_id), r = db.research.filter(function (x) { return x.student_id === s.id; })[0], rl = _rel(db, s.id);
      var closed = _ACT.researchClosedReason(s, rl.courses, rl.exams); if (closed) throw new Error(closed);
      if (r) _checkVersion(r, a.baseUpdatedAt);
      // the order and the defense date come from the defense file (dossier, committees, confirmation, date, order)
      _DEFENSE_KEYS.forEach(function (k) { if (k in a.patch && String(a.patch[k] || '') !== String((r || {})[k] || '')) throw new Error('يُسجَّل موعد المناقشة والأمر الإداري من ملف المناقشة'); });
      _stepOrder(s, r || {}, a.patch, ctx.today);
      var merged = Object.assign({}, r || {}, a.patch);
      if (s.thesis_lang === 'إنجليزية' && !merged.english_letter_no && (merged.lang_delivery_date || merged.lang_evaluator)) throw new Error('يجب تسجيل كتاب الكتابة بالإنجليزية أولاً');
      // Grades come after the defense; each is a number from 0 to 100 (kept as typed, without the Arabic digits).
      ['courses_avg', 'defense_grade'].forEach(function (k) {
        if (!(k in a.patch)) return;
        var g = _ACT.parseGrade(a.patch[k]);
        if (g === null) { a.patch[k] = ''; return; }
        if (!merged.defense_date) throw new Error('تُدخل الدرجات بعد انعقاد المناقشة: لم يُحدَّد موعدها بعد');
        if (merged.defense_date > ctx.today) throw new Error('تُدخل الدرجات بعد انعقاد المناقشة (' + merged.defense_date + ')');
        if (isNaN(g)) throw new Error('الدرجة يجب أن تكون رقماً، مثل 82.5');
        if (g < 0 || g > 100) throw new Error('الدرجة بين 0 و100');
        a.patch[k] = String(g);
      });
      var after = Object.assign({}, merged, a.patch);
      if (!after.defense_date && (after.courses_avg || after.defense_grade)) throw new Error('لا يُحذف تاريخ المناقشة والدرجات مسجّلة: احذف الدرجات أولاً');
      delete a.patch.final_grade;
      if (!r) { r = { student_id: s.id }; db.research.push(r); }
      delete a.patch.student_id;
      Object.assign(r, a.patch, { updated_at: ctx.stamp(), updated_by: ctx.user });
      _refresh(db, s, ctx); _audit(db, ctx, 'خطوات البحث', s.id, Object.keys(a.patch).join('، ')); return r;
    },
    // ---- Defense committees (ست إيمان) ----
    saveExaminer: function (db, a, ctx) {
      db.examiners = db.examiners || [];
      var v = {}; ['name', 'degree', 'title', 'specialty', 'workplace', 'dept'].forEach(function (k) { v[k] = String(a[k] == null ? '' : a[k]).trim(); });
      v.name = v.name.replace(/^\s*(?:(?:أ|م|د)\.\s*)+/, '');   // «د.», «أ.م.د.» …: the title and degree have their own fields
      if (!v.name || !v.title || !v.specialty || !v.workplace) throw new Error('أدخل الاسم واللقب العلمي والتخصص الدقيق ومكان العمل');
      var key = _ACT.examinerKey(v.name);
      var same = db.examiners.filter(function (e) { return e.id !== a.id && _ACT.examinerKey(e.name) === key; })[0];
      if (same) throw new Error('الاسم «' + same.name + '» موجود في قاعدة الأساتذة');
      var e = a.id ? db.examiners.filter(function (x) { return x.id === a.id; })[0] : null;
      if (a.id && !e) throw new Error('لم يُعثر على الأستاذ');
      if (!e) {
        // the browser picks the number for an instant save, so its copy and the server's agree; taken or malformed: a new one
        var want = /^EX-[A-Za-z0-9]{1,24}$/.test(String(a.new_id || '')) && !db.examiners.some(function (x) { return x.id === a.new_id; }) ? a.new_id : '';
        var n = db.examiners.reduce(function (m, x) { return Math.max(m, /^EX-\d+$/.test(x.id) ? Number(x.id.slice(3)) : 0); }, 0) + 1;
        e = { id: want || 'EX-' + String(n).padStart(3, '0'), verified_at: '' }; db.examiners.push(e);
      } else if (['name', 'degree', 'title', 'specialty', 'workplace'].some(function (k) { return String(e[k] || '') !== v[k]; })) {
        e.verified_at = '';   // new details: the department confirms them again
      }
      Object.assign(e, v, { updated_at: ctx.stamp(), updated_by: ctx.user });
      _audit(db, ctx, 'قاعدة الأساتذة', '', e.id + ' ' + e.name); return e;
    },
    // A list of examiners from an Excel sheet, in one save: names already there and incomplete rows are skipped and listed.
    importExaminers: function (db, a, ctx) {
      var rows = a.rows || [], added = 0, skipped = [], self = this;
      if (!rows.length) throw new Error('لا توجد صفوف للاستيراد');
      if (rows.length > 1000) throw new Error('الملف كبير: 1000 أستاذ على الأكثر في المرة الواحدة');
      rows.forEach(function (row) {
        try { self.saveExaminer(db, { name: row.name, degree: row.degree, title: row.title, specialty: row.specialty, workplace: row.workplace, dept: row.dept, new_id: row.new_id }, ctx); added++; }
        catch (err) { skipped.push({ name: String(row.name || ''), reason: err.message }); }
      });
      return { added: added, skipped: skipped };
    },
    deleteExaminer: function (db, a, ctx) {
      var e = (db.examiners || []).filter(function (x) { return x.id === a.id; })[0];
      if (!e) throw new Error('لم يُعثر على الأستاذ');
      var used = (db.committee || []).filter(function (c) { return c.examiner_id === e.id; })[0];
      if (used) throw new Error('«' + e.name + '» في لجنة ' + used.kind + ' للطالب ' + _find(db, used.student_id).name + '؛ لا يُحذف');
      db.examiners.splice(db.examiners.indexOf(e), 1); _audit(db, ctx, 'قاعدة الأساتذة', '', 'حذف ' + e.name); return { id: e.id };
    },
    saveCommittee: function (db, a, ctx) {
      db.committee = db.committee || [];
      var s = _defenseStudent(db, a.student_id), kind = a.kind === 'استلال' ? 'استلال' : 'مناقشة';
      // the order of the file first (it says what to do next), then the members themselves
      var r0 = db.research.filter(function (x) { return x.student_id === s.id; })[0] || {};
      _fileOpen(s, r0);
      if (kind === 'مناقشة' && !r0.dossier_date) throw new Error('سجّل استلام المحضر أولاً');
      if (kind === 'استلال' && _ACT.committeeCheck(s, db.committee.filter(function (c) { return c.student_id === s.id && c.kind === 'مناقشة'; }), [], 'مناقشة').errors.length)
        throw new Error('سجّل لجنة المناقشة أولاً');
      var list = (a.members || []).map(function (m) { return { examiner_id: m.examiner_id, role: kind === 'مناقشة' ? m.role : '' }; });
      list.forEach(function (m) {
        if (!(db.examiners || []).some(function (e) { return e.id === m.examiner_id; })) throw new Error('اختر الأستاذ من قاعدة الأساتذة');
        if (kind === 'مناقشة' && _ACT.DEFENSE_ROLES.indexOf(m.role) < 0) throw new Error('اختر صفة كل عضو: رئيساً أو عضواً أو عضواً ومشرفاً');
      });
      var other = db.committee.filter(function (c) { return c.student_id === s.id && c.kind !== kind; }).map(function (c) { return c.examiner_id; });
      var chk = _ACT.committeeCheck(s, list, other, kind, db); if (chk.errors.length) throw new Error(chk.errors[0]);
      var r = _researchRow(db, s), before = db.committee.filter(function (c) { return c.student_id === s.id && c.kind === kind; });
      var changed = JSON.stringify(before.map(function (c) { return [c.examiner_id, c.role]; })) !== JSON.stringify(list.map(function (m) { return [m.examiner_id, m.role]; }));
      if (kind === 'مناقشة' && changed) _clashGate(db, s, r, r.defense_date, list.map(function (m) { return m.examiner_id; }), a.allowClash, ctx);
      db.committee = db.committee.filter(function (c) { return !(c.student_id === s.id && c.kind === kind); });
      list.forEach(function (m, i) { db.committee.push({ student_id: s.id, kind: kind, ord: i + 1, examiner_id: m.examiner_id, role: m.role, entered_at: ctx.stamp(), entered_by: ctx.user }); });
      // the department confirmed another committee: this one waits for its own confirmation
      if (kind === 'مناقشة' && changed && r.confirmed_at) { r.confirmed_at = ''; r.confirmed_by = ''; }
      r.updated_at = ctx.stamp(); r.updated_by = ctx.user;
      _refresh(db, s, ctx); _audit(db, ctx, 'لجنة ' + kind, s.id, list.map(function (m) { return _exNameA(db, m.examiner_id) + (m.role ? ' (' + m.role + ')' : ''); }).join('، ')); return s;
    },
    saveDefense: function (db, a, ctx) {
      var s = _defenseStudent(db, a.student_id), r = _researchRow(db, s), p = {};
      ['dossier_date', 'dept_letter_no', 'dept_letter_date', 'plag_ratio', 'defense_date', 'defense_time', 'defense_hall', 'defense_order', 'defense_order_date'].forEach(function (k) { if (a.patch && k in a.patch) p[k] = String(a.patch[k] == null ? '' : a.patch[k]).trim(); });
      var after = Object.assign({}, r, p), mine = (db.committee || []).filter(function (c) { return c.student_id === s.id; });
      var defense = mine.filter(function (c) { return c.kind === 'مناقشة'; });
      _fileOpen(s, r);
      if ('dossier_date' in p && !p.dossier_date && r.dossier_date && mine.length) throw new Error('لا يُحذف تاريخ المحضر وبعده لجان مسجّلة');
      if ('plag_ratio' in p && p.plag_ratio !== '') {
        var g = _ACT.parseGrade(p.plag_ratio); if (isNaN(g) || g < 0 || g > 100) throw new Error('نسبة الاستلال رقم بين 0 و100'); p.plag_ratio = String(g);
      }
      // The department's confirmation is a tick: Iman sends the committee by WhatsApp and the department confirms by phone.
      var tick = a.patch && 'confirmed' in a.patch ? !!a.patch.confirmed : null;
      if (tick && _ACT.committeeCheck(s, defense, [], 'مناقشة').errors.length) throw new Error('سجّل لجنة المناقشة كاملة قبل تأكيد القسم');
      if (tick && !mine.some(function (c) { return c.kind === 'استلال'; })) throw new Error('سجّل لجنة الاستلال أولاً');
      if (tick === true && !r.confirmed_at) { p.confirmed_at = ctx.today; p.confirmed_by = ctx.user || ''; }
      if (tick === false) { p.confirmed_at = ''; p.confirmed_by = ''; }
      after = Object.assign({}, r, p);
      if ('defense_date' in p && p.defense_date !== (r.defense_date || '') && (r.courses_avg || r.defense_grade))
        throw new Error('لا يُغيَّر موعد المناقشة والدرجات مسجّلة: احذف الدرجات أولاً');
      // defenses are held Sunday to Thursday: Friday and Saturday are holidays (even with «حفظ رغم التعارض»)
      if ('defense_date' in p && p.defense_date && p.defense_date !== (r.defense_date || '') && [5, 6].indexOf(new Date(p.defense_date + 'T12:00:00Z').getUTCDay()) >= 0)
        throw new Error('لا تُحدَّد مناقشة يوم الجمعة أو السبت: اختر يوماً من الأحد إلى الخميس');
      var dateSet = ['defense_date', 'defense_time'].some(function (k) { return k in p && p[k] && p[k] !== (r[k] || ''); });
      if (dateSet && !after.confirmed_at) throw new Error('أشّر تأكيد القسم أولاً، ثم حدّد موعد المناقشة');
      // checked when the order is entered or changed: an order typed in step 6 before the files existed stays, and its file can be filled in
      if (p.defense_order && p.defense_order !== (r.defense_order || '')) {
        var need = !after.dossier_date ? 'سجّل تاريخ استلام المحضر' : _ACT.committeeCheck(s, defense, [], 'مناقشة').errors.length ? 'سجّل لجنة المناقشة كاملة'
          : !mine.some(function (c) { return c.kind === 'استلال'; }) ? 'سجّل لجنة الاستلال' : !after.confirmed_at ? 'أشّر تأكيد القسم لمعلومات أعضاء اللجنة'
          : !(after.defense_date && after.defense_time) ? 'حدّد موعد المناقشة وساعتها' : !after.defense_order_date ? 'أدخل تاريخ الأمر الإداري' : '';
        if (need) throw new Error('لا يصدر الأمر الإداري بعد: ' + need);
      }
      if ('defense_date' in p && p.defense_date !== (r.defense_date || '')) _clashGate(db, s, r, p.defense_date, null, a.allowClash, ctx);
      if (!after.defense_hall && (p.defense_date || p.defense_time)) p.defense_hall = _ACT.DEFENSE_HALL;
      // the department's confirmation covers each member's details as they stand now
      if (p.confirmed_at) defense.forEach(function (c) {
        var e = (db.examiners || []).filter(function (x) { return x.id === c.examiner_id; })[0]; if (e) e.verified_at = p.confirmed_at;
      });
      Object.assign(r, p, { updated_at: ctx.stamp(), updated_by: ctx.user });
      _refresh(db, s, ctx); _audit(db, ctx, 'ملف المناقشة', s.id, Object.keys(p).join('، ')); return s;
    },
    addExtension: function (db, a, ctx) {
      var s = _find(db, a.student_id);
      if (s.status === 'خريج') throw new Error('الطالب خريج: لا تمديد بعد التخرج');
      var range = pushExtension(db, s, Number(a.months), a.order_no, a.order_date, ctx);
      _refresh(db, s, ctx); _audit(db, ctx, 'تمديد', s.id, a.months + ' أشهر'); return range;
    },
    addEvent: function (db, a, ctx) {
      var s = _find(db, a.student_id);
      if (s.status === 'خريج') throw new Error('الطالب خريج: لا يمكن تغيير حالته بعد التخرج');
      var out = _ACT.applyEvent(s, a), back = a.new_status === 'عائد بالاستمرارية', mineEv = db.events.filter(function (e) { return e.student_id === s.id; });
      // After failing the comprehensive exam twice the return is mandatory and on the first start: no extension.
      var onFirstStart = back && _ACT.pendingDecisionKind(s, mineEv) === 'exam';
      if (back && !a.order_no) throw new Error('العودة بالاستمرارية تحتاج رقم الأمر الجامعي');
      if (back && _ACT.continuityReturnsLeft(s, mineEv) <= 0)
        throw new Error('عاد الطالب بالاستمرارية مرتين، وهذا هو الحد؛ لا يبقى إلا ترقين القيد');
      if (onFirstStart && a.ext_months) throw new Error('العودة بعد الرسوب في الامتحان الشامل على أول مباشرة: بلا تمديد');
      // Any other return with continuity comes with an extension, recorded in the same step.
      if (back && !onFirstStart && [3, 6, 12].indexOf(Number(a.ext_months)) < 0) throw new Error('العودة بالاستمرارية تحتاج تمديداً إلزامياً: اختر مدته (3 أو 6 أو 12 شهراً)');
      db.events.push({ student_id: s.id, prev_status: s.status, new_status: a.new_status, reason: a.reason || '', order_no: a.order_no || '', order_date: a.order_date || '',
        postpone_type: a.postpone_type || '', postpone_months: out.postpone_months, entered_at: ctx.stamp(), entered_by: ctx.user });
      Object.assign(s, out.patch);
      if (back && !onFirstStart) { _refresh(db, s, ctx); pushExtension(db, s, Number(a.ext_months), a.ext_order_no || a.order_no, a.ext_order_date || a.order_date, ctx); }
      _refresh(db, s, ctx); _audit(db, ctx, 'تغيير حالة', s.id, a.new_status + (onFirstStart ? ' على أول مباشرة' : back ? ' مع تمديد ' + a.ext_months + ' أشهر' : '')); return s;
    },
    logLetter: function (db, a, ctx) {
      var s = _find(db, a.student_id), t = _type(db, a.letter_type), n = 0;
      // The letter linked to the language-evaluator step fills that step, so it waits for the research to open.
      if (String(t.linked_step) === '4') {
        var rl = _rel(db, s.id), closed = _ACT.researchClosedReason(s, rl.courses, rl.exams); if (closed) throw new Error(closed);
        // it records the language step, so it follows the step order like a save on the student page
        var r0 = db.research.filter(function (x) { return x.student_id === s.id; })[0] || {};
        if (!r0.lang_delivery_date) {
          if (s.thesis_lang === 'إنجليزية' && !r0.english_letter_no) throw new Error('يجب تسجيل كتاب الكتابة بالإنجليزية أولاً');
          _stepOrder(s, r0, { lang_delivery_date: ctx.today }, ctx.today, true);   // (an older record may already hold the scientific date)
        }
      }
      db.letters.forEach(function (l) { n = Math.max(n, Number(String(l.id).replace(/\D/g, '')) || 0); });
      var id = 'L-' + (n + 1);
      db.letters.push({ id: id, student_id: s.id, letter_type: t.name, recipient: a.recipient || '', issued_at: ctx.stamp(), issued_by: ctx.user, letter_no: '',
        notes: a.extras && Object.keys(a.extras).length ? JSON.stringify(a.extras) : '' });
      if (a.recipient) {
        var rc = db.recipients.filter(function (x) { return x.name === a.recipient; })[0];
        if (rc) rc.uses = (Number(rc.uses) || 0) + 1; else db.recipients.push({ name: a.recipient, uses: 1 });
      }
      if (String(t.linked_step) === '4') {
        var r = _researchRow(db, s);
        if (!r.lang_delivery_date) { r.lang_delivery_date = ctx.today; if (!r.lang_evaluator) r.lang_evaluator = a.recipient || ''; r.updated_at = ctx.stamp(); r.updated_by = ctx.user; _refresh(db, s, ctx); }
      }
      _audit(db, ctx, 'إصدار كتاب', s.id, t.name); return { id: id };
    },
    setLetterNo: function (db, a, ctx) {
      var l = db.letters.filter(function (x) { return x.id === a.id; })[0]; if (!l) throw new Error('الكتاب غير موجود');
      if (!a.letter_no) throw new Error('أدخل رقم الكتاب');
      l.letter_no = a.letter_no; _audit(db, ctx, 'رقم كتاب', l.student_id, a.letter_no); return l;
    },
    saveTemplateMeta: function (db, a, ctx) {
      var t = _type(db, a.letterType);
      t.template_file_id = a.fileId; t.template_updated_at = ctx.stamp(); t.template_updated_by = ctx.user;
      if (a.tags) t.template_tags = Array.isArray(a.tags) ? a.tags.join('، ') : String(a.tags);
      if (a.extra_fields !== undefined && a.extra_fields !== null) t.extra_fields = a.extra_fields;
      _audit(db, ctx, 'تحديث قالب', '', t.name); return t;
    },
    addLetterTypeMeta: function (db, a, ctx) {
      var name = String(a.name || '').trim();
      if (!name) throw new Error('اكتب اسم الكتاب');
      if (db.letter_types.some(function (x) { return x.name === name; })) throw new Error('يوجد كتاب بهذا الاسم');
      var t = { name: name, template_file_id: a.fileId || '', linked_step: '', extra_fields: a.extra_fields || '', color: a.color || '#5b5bd6',
        default_recipient: a.recipient || '', template_updated_at: ctx.stamp(), template_updated_by: ctx.user, active: 'نعم',
        template_tags: Array.isArray(a.tags) ? a.tags.join('، ') : String(a.tags || '') };
      db.letter_types.push(t); _audit(db, ctx, 'نوع كتاب جديد', '', name); return t;
    },
    updateLetterType: function (db, a, ctx) {
      var t = _type(db, a.name);
      ['color', 'extra_fields', 'default_recipient', 'active', 'template_tags'].forEach(function (k) { if (a.patch && k in a.patch) t[k] = a.patch[k]; });
      _audit(db, ctx, 'تعديل نوع كتاب', '', t.name); return t;
    },
    // The template file stays in the Drive folder; letters already issued keep the type's name in their record.
    deleteLetterType: function (db, a, ctx) {
      var t = _type(db, a.name);
      if (t.linked_step) throw new Error('هذا الكتاب مرتبط بخطوة في صفحة الطالب، فلا يُحذف');
      db.letter_types = db.letter_types.filter(function (x) { return x !== t; });
      _audit(db, ctx, 'حذف نوع كتاب', '', t.name); return { name: t.name };
    },
    clearDemo: function (db, a, ctx) {
      var ids = _demoIds(db), set = {};
      ids.forEach(function (id) { set[id] = true; });
      var before = db.students.length;
      db.students = db.students.filter(function (s) { return !set[s.id]; });
      RELATED_SHEETS.forEach(function (k) { db[k] = db[k].filter(function (x) { return !set[x.student_id]; }); });
      db.audit = db.audit.filter(function (x) { return !set[x.student_id]; });
      _setting(db, 'demo_ids', '');
      // the practice examiners go too, unless a real student's committee uses one
      var demoEx = (db.settings.filter(function (x) { return x.key === 'demo_examiners'; })[0] || {}).value || '';
      demoEx.split(',').filter(Boolean).forEach(function (id) {
        if (!(db.committee || []).some(function (c) { return c.examiner_id === id; })) db.examiners = (db.examiners || []).filter(function (e) { return e.id !== id; });
      });
      _setting(db, 'demo_examiners', '');
      _audit(db, ctx, 'مسح البيانات الوهمية', '', String(before - db.students.length));
      return { removed: before - db.students.length };
    }
  };
}

if (typeof module !== 'undefined') module.exports = { createActions, recomputeAll, nextStudentId, studentRow, RELATED_SHEETS, localDbFromSnapshot, freshFor, applyFresh };
