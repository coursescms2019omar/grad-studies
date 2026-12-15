// Every operation of the system on an in-memory copy of the sheets (db = {sheetKey: rows[]}).
// The demo page keeps db in the browser; Apps Script loads it from the Google Sheet and writes the changes back.
// File storage (templates), sessions and tokens stay with each host; everything else lives here once.
var _ACT = (typeof require !== 'undefined' && typeof module !== 'undefined')
  ? Object.assign({}, require('./schema.gen.js'), require('./timeline.js'), require('./arabic.js'), require('./records.js'), require('./status.js'))
  : { SCHEMA: SCHEMA, computeTimeline: computeTimeline, nextExtensionRange: nextExtensionRange, duplicateLevel: duplicateLevel,
      recompute: recompute, nextCourseAttempt: nextCourseAttempt, applyEvent: applyEvent, settingsFromRows: settingsFromRows, listsFromRows: listsFromRows, continuityReturnsLeft: continuityReturnsLeft,
      finalGrade: finalGrade, parseGrade: parseGrade, pendingDecisionKind: pendingDecisionKind, examAttemptsLeft: examAttemptsLeft,
      researchClosedReason: researchClosedReason, EXAM_FAIL_REASON: EXAM_FAIL_REASON };

var RELATED_SHEETS = ['courses', 'exams', 'research', 'extensions', 'events', 'letters'];

function _settings(db) { return _ACT.settingsFromRows(db.settings); }
function _rel(db, id) {
  var by = function (k) { return (db[k] || []).filter(function (x) { return x.student_id === id; }); };
  return { courses: by('courses'), exams: by('exams'), research: by('research')[0] || {}, extensions: by('extensions'), events: by('events'), letters: by('letters') };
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
var CONFIG_SHEETS = ['settings', 'lists', 'synonyms', 'letter_types', 'recipients'];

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
  var bulk = { importStudents: 1, clearDemo: 1 }, config = { saveTemplate: 1, addLetterType: 1, updateLetterType: 1, setTemplateTags: 1, setSetting: 1, logLetter: 1, saveTemplateMeta: 1, addLetterTypeMeta: 1 };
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
      var merged = Object.assign({}, r || {}, a.patch);
      if (s.thesis_lang === 'إنجليزية' && !merged.english_letter_no && (merged.lang_delivery_date || merged.lang_evaluator)) throw new Error('يجب تسجيل كتاب الكتابة بالإنجليزية أولاً');
      // Grades come after the defense; each is a number from 0 to 100 (kept as typed, without the Arabic digits).
      ['courses_avg', 'defense_grade'].forEach(function (k) {
        if (!(k in a.patch)) return;
        var g = _ACT.parseGrade(a.patch[k]);
        if (g === null) { a.patch[k] = ''; return; }
        if (!merged.defense_date) throw new Error('تُدخل الدرجات بعد المناقشة: سجّل تاريخ المناقشة أولاً');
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
      if (String(t.linked_step) === '4') { var rl = _rel(db, s.id), closed = _ACT.researchClosedReason(s, rl.courses, rl.exams); if (closed) throw new Error(closed); }
      db.letters.forEach(function (l) { n = Math.max(n, Number(String(l.id).replace(/\D/g, '')) || 0); });
      var id = 'L-' + (n + 1);
      db.letters.push({ id: id, student_id: s.id, letter_type: t.name, recipient: a.recipient || '', issued_at: ctx.stamp(), issued_by: ctx.user, letter_no: '',
        notes: a.extras && Object.keys(a.extras).length ? JSON.stringify(a.extras) : '' });
      if (a.recipient) {
        var rc = db.recipients.filter(function (x) { return x.name === a.recipient; })[0];
        if (rc) rc.uses = (Number(rc.uses) || 0) + 1; else db.recipients.push({ name: a.recipient, uses: 1 });
      }
      if (String(t.linked_step) === '4') {
        var r = db.research.filter(function (x) { return x.student_id === s.id; })[0];
        if (r && !r.lang_delivery_date) { r.lang_delivery_date = ctx.today; if (!r.lang_evaluator) r.lang_evaluator = a.recipient || ''; r.updated_at = ctx.stamp(); r.updated_by = ctx.user; _refresh(db, s, ctx); }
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
    clearDemo: function (db, a, ctx) {
      var ids = _demoIds(db), set = {};
      ids.forEach(function (id) { set[id] = true; });
      var before = db.students.length;
      db.students = db.students.filter(function (s) { return !set[s.id]; });
      RELATED_SHEETS.forEach(function (k) { db[k] = db[k].filter(function (x) { return !set[x.student_id]; }); });
      db.audit = db.audit.filter(function (x) { return !set[x.student_id]; });
      _setting(db, 'demo_ids', '');
      _audit(db, ctx, 'مسح البيانات الوهمية', '', String(before - db.students.length));
      return { removed: before - db.students.length };
    }
  };
}

if (typeof module !== 'undefined') module.exports = { createActions, recomputeAll, nextStudentId, studentRow, RELATED_SHEETS, localDbFromSnapshot, freshFor, applyFresh };
