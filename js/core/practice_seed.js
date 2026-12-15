// 100 fictional students for trying the system by hand before handover: every degree and every situation
// (courses, resit, comprehensive exam, research, ending within three months, ended without extension, extended,
// defended, graduated, postponed, withdrawn, transferred, terminated, returned). They are made through the real
// actions, so statuses, end dates and alerts come out exactly as for real students; their ids are returned so the
// host can add them to demo_ids and «مسح البيانات الوهمية» removes them with everything recorded for them.
var _PS = (typeof require !== 'undefined' && typeof module !== 'undefined')
  ? Object.assign({}, require('./dates.js'), require('./records.js'), require('./actions.js'))
  : { addMonths: addMonths, listsFromRows: listsFromRows, createActions: createActions };

var PRACTICE_PLAN = [
  // [degree, how many, situation]
  ['دبلوم عالي', 6, 'courses'], ['دبلوم عالي', 4, 'soon'], ['دبلوم عالي', 2, 'ended'], ['دبلوم عالي', 2, 'extended'],
  ['دبلوم عالي', 3, 'graduated'], ['دبلوم عالي', 1, 'withdrawn'],
  ['ماجستير', 8, 'courses'], ['ماجستير', 2, 'resit'], ['ماجستير', 7, 'research'], ['ماجستير', 7, 'soon'], ['ماجستير', 4, 'ended'],
  ['ماجستير', 5, 'extended'], ['ماجستير', 2, 'extended2'], ['ماجستير', 4, 'defended'], ['ماجستير', 4, 'graduated'],
  ['ماجستير', 2, 'postponed'], ['ماجستير', 1, 'terminated'], ['ماجستير', 1, 'terminatedFinal'], ['ماجستير', 1, 'returned'], ['ماجستير', 1, 'exhausted'], ['ماجستير', 1, 'transferred'],
  ['دكتوراه', 6, 'courses'], ['دكتوراه', 3, 'exam'], ['دكتوراه', 1, 'examFailed'], ['دكتوراه', 1, 'examTerminated'], ['دكتوراه', 1, 'examReturned'], ['دكتوراه', 6, 'research'], ['دكتوراه', 4, 'soon'],
  ['دكتوراه', 2, 'ended'], ['دكتوراه', 3, 'extended'], ['دكتوراه', 2, 'defended'], ['دكتوراه', 2, 'graduated'], ['دكتوراه', 1, 'postponed']
];

function buildPractice(db, todayIso, ctx) {
  // A different sequence for each batch already in the sheet, so the menu can be used again without repeating anyone.
  var A = _PS.createActions(), L = _PS.listsFromRows(db.lists || []), seed = 7121 + 97 * db.students.length;
  var rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  var pick = function (a) { return a[Math.floor(rnd() * a.length)]; }, chance = function (p) { return rnd() < p; };
  var M = ['محمد', 'أحمد', 'علي', 'حسين', 'عمر', 'يوسف', 'إبراهيم', 'خالد', 'مصطفى', 'سيف', 'زيد', 'حيدر', 'ياسر', 'عبد الله', 'مهند', 'أنس', 'بلال', 'فراس', 'وسام', 'رائد', 'ليث', 'سعد', 'باسل', 'معاذ', 'قتيبة', 'نزار'];
  var F = ['مريم', 'فاطمة', 'زينب', 'سارة', 'نور', 'رسل', 'هبة', 'آية', 'دعاء', 'شهد', 'رغد', 'هالة', 'سرى', 'إسراء', 'ضحى', 'رنا', 'لمى', 'بان', 'تبارك', 'أسيل', 'غفران', 'ريم'];
  var FAM = ['الحمداني', 'الطائي', 'الجبوري', 'العبيدي', 'النعيمي', 'الدباغ', 'الصائغ', 'الحيالي', 'الشمري', 'العزاوي', 'البدراني', 'الراوي', 'السبعاوي', 'الجادر', 'الحديدي', 'الملاح', 'العمري', 'الدوري', 'الكيلاني', 'اللهيبي'];
  var SUP = ['أ.د. نزار عبد الرحمن الملاح', 'أ.م.د. هالة صبري الدباغ', 'م.د. أنس خليل الطائي', 'أ.م.د. فراس محمود العبيدي', 'أ.د. سناء يونس الحيالي', 'م.د. ليث قاسم الجبوري'];
  var TOPICS = ['كشف التسلل في الشبكات بالتعلم العميق', 'جدولة المهام في الحوسبة السحابية', 'تصنيف الصور الطبية بالشبكات العصبية', 'نمذجة بيانات الأمطار في نينوى',
    'حلول تقريبية لمعادلات تكاملية غير خطية', 'تشفير الصور بالأنظمة الفوضوية', 'تحليل المشاعر للنصوص العربية', 'جدولة الإنتاج بالخوارزميات الجينية', 'التعرف على الكلام العربي', 'أمن إنترنت الأشياء'];
  var depts = (L.dept && L.dept.length) ? L.dept : ['علوم الحاسوب'];
  var years = { 'دبلوم عالي': 1, 'ماجستير': 2, 'دكتوراه': 3 }, used = {}, ids = [];
  db.students.forEach(function (s) { used[s.name] = 1; });
  var add = function (iso, months, days) { var d = _PS.addMonths(iso, months); if (!days) return d; var t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + days); return t.toISOString().slice(0, 10); };
  var nameOf = function (male) { for (;;) { var n = [male ? pick(M) : pick(F), pick(M), pick(M), pick(FAM)].join(' '); if (!used[n]) { used[n] = 1; return n; } } };
  var order = function (p) { return p + '/' + (100 + Math.floor(rnd() * 900)); };

  PRACTICE_PLAN.forEach(function (row) {
    var degree = row[0], n = row[1], kind = row[2], Y = years[degree];
    for (var i = 0; i < n; i++) {
      // Start date chosen so that the situation is true today.
      var start = {
        courses: add(todayIso, -1, -Math.floor(rnd() * 20)), resit: add(todayIso, -2, -10),
        exam: add(todayIso, -11, -i * 9), examFailed: add(todayIso, -13), examTerminated: add(todayIso, -15), examReturned: add(todayIso, -17), research: add(todayIso, -12 * Y + 7 + Math.floor(rnd() * 5)),
        soon: add(todayIso, -12 * Y + 1 + (i % 3), -3 - i), ended: add(todayIso, -12 * Y - 1 - i, -5), extended: add(todayIso, -12 * Y - 2 - (i % 2), -4),
        extended2: add(todayIso, -12 * Y - 8, -6), defended: add(todayIso, -12 * Y + 1, -20 - i * 6), graduated: add(todayIso, -12 * Y - 6 - i * 2),
        postponed: add(todayIso, -12 * Y + 9), withdrawn: add(todayIso, -4), terminated: add(todayIso, -12), terminatedFinal: add(todayIso, -12, -9), returned: add(todayIso, -13), exhausted: add(todayIso, -22),
        transferred: add(todayIso, -6)
      }[kind];
      var male = chance(0.5), dept = pick(depts), specs = L.spec_exact && L.spec_exact[dept];
      var s = A.createStudent(db, { student: { name: nameOf(male), gender: male ? 'ذكر' : 'أنثى', mother: pick(F) + ' ' + pick(M), dept: dept, spec_general: dept,
        spec_exact: specs ? pick(specs) : dept, degree: degree, channel: pick(['عامة', 'عامة', 'عامة', 'خاصة', 'امتيازات']), start_date: start,
        thesis_lang: degree === 'دبلوم عالي' ? '' : (chance(0.3) ? 'إنجليزية' : 'عربية'), admit_order: order('ق'), admit_order_date: add(start, 0, -20),
        birth_year: String(1985 + Math.floor(rnd() * 14)), prev_avg: String(65 + Math.floor(rnd() * 25)), job: chance(0.5) ? pick(['مدرس مساعد', 'مبرمج', 'موظف', 'معلم']) : '',
        notes: 'طالب وهمي للتجربة' } }, ctx);
      ids.push(s.id);
      var id = s.id, english = s.thesis_lang === 'إنجليزية';
      if (kind === 'courses') continue;   // results come at the end of the second course
      if (kind === 'withdrawn') { A.addEvent(db, { student_id: id, new_status: 'منسحب', reason: 'طلب الطالب', order_no: order('س'), order_date: add(todayIso, -1) }, ctx); continue; }
      if (kind === 'transferred') {
        A.addEvent(db, { student_id: id, new_status: 'منقول', reason: 'نقل إلى جامعة أخرى', order_no: order('ن'), order_date: add(todayIso, -2) }, ctx); continue; }
      if (kind === 'resit') { A.saveCourses(db, { items: [{ student_id: id, course1: 'ناجح', course2: 'مكمل' }] }, ctx); continue; }
      if (kind === 'exhausted') {   // failed three times, came back twice: only ترقين is left, waiting for the decision
        for (var round = 0; round < 3; round++) {
          A.saveCourses(db, { items: [{ student_id: id, course1: 'مكمل', course2: 'ناجح', round2: 'راسب' }] }, ctx);
          if (round < 2) A.addEvent(db, { student_id: id, new_status: 'عائد بالاستمرارية', reason: 'رسوب في الدور الثاني', order_no: order('ج'), order_date: add(start, 8 + round * 6), ext_months: 6 }, ctx);
        }
        continue;
      }
      if (kind === 'terminated' || kind === 'terminatedFinal' || kind === 'returned') {
        A.saveCourses(db, { items: [{ student_id: id, course1: 'مكمل', course2: 'ناجح', round2: 'راسب' }] }, ctx);
        // terminated: waits for the office's decision; terminatedFinal: ترقين confirmed; returned: back with a mandatory extension.
        if (kind === 'terminatedFinal') A.addEvent(db, { student_id: id, new_status: 'مرقّن قيده', reason: 'إنهاء العلاقة', order_no: order('ج'), order_date: add(todayIso, 0, -20) }, ctx);
        if (kind === 'returned') A.addEvent(db, { student_id: id, new_status: 'عائد بالاستمرارية', reason: 'قرار مجلس الكلية', order_no: order('ج'), order_date: add(todayIso, -1), ext_months: 6 }, ctx);
        continue;
      }
      // Everyone else passed the courses (a few after a resit).
      var resat = chance(0.2);
      A.saveCourses(db, { items: [resat ? { student_id: id, course1: 'ناجح', course2: 'مكمل', round2: 'ناجح' } : { student_id: id, course1: 'ناجح', course2: 'ناجح' }] }, ctx);
      if (degree === 'دكتوراه') {
        if (kind === 'exam') continue;
        if (kind === 'examFailed') { A.saveExam(db, { student_id: id, exam_date: add(todayIso, -1), result: 'راسب' }, ctx); continue; }
        // failed both attempts: waits for the mandatory return on the first start; or came back to the exam (no extension)
        if (kind === 'examTerminated' || kind === 'examReturned') {
          A.saveExam(db, { student_id: id, exam_date: add(todayIso, -4), result: 'راسب' }, ctx);
          A.saveExam(db, { student_id: id, exam_date: add(todayIso, -2), result: 'راسب' }, ctx);
          if (kind === 'examReturned') A.addEvent(db, { student_id: id, new_status: 'عائد بالاستمرارية', reason: 'رسوب في الامتحان الشامل مرتين', order_no: order('ج'), order_date: add(todayIso, 0, -10) }, ctx);
          continue;
        }
        A.saveExam(db, { student_id: id, exam_date: add(start, 11), result: 'ناجح' }, ctx);
      }
      var patch = { title: pick(TOPICS), supervisor: pick(SUP), supervision_date: add(start, degree === 'دكتوراه' ? 13 : 8) };
      if (english && chance(0.75)) { patch.english_letter_no = order('ل'); patch.english_letter_date = add(start, 9); }
      var late = ['soon', 'ended', 'extended', 'extended2', 'defended', 'graduated', 'postponed'].indexOf(kind) >= 0;
      if (late && (!english || patch.english_letter_no)) { patch.lang_evaluator = pick(SUP); patch.lang_delivery_date = add(start, 12 * Y - 4); }
      if (late && chance(0.7)) { patch.sci_evaluator = pick(SUP); patch.sci_delivery_date = add(start, 12 * Y - 3); patch.sci_grade = pick(['جيد جداً', 'امتياز', 'جيد']); }
      if (kind === 'defended' || kind === 'graduated') {
        if (!patch.lang_evaluator) { patch.english_letter_no = patch.english_letter_no || order('ل'); patch.english_letter_date = patch.english_letter_date || add(start, 9); patch.lang_evaluator = pick(SUP); patch.lang_delivery_date = add(start, 12 * Y - 4); }
        patch.defense_order = order('م'); patch.defense_order_date = add(start, 12 * Y - 2);
        patch.defense_date = kind === 'defended' ? add(todayIso, 0, -10 - i * 7) : add(start, 12 * Y - 1);
        if (kind === 'graduated') { patch.grad_order = order('خ'); patch.grad_order_date = add(start, 12 * Y + 1); }
        // the graduates mostly have their grades and final grade; the defended ones wait for the office to enter them
        if (kind === 'graduated' && chance(0.75)) { patch.courses_avg = String(70 + Math.floor(rnd() * 250) / 10); patch.defense_grade = String(75 + Math.floor(rnd() * 23)); }
      }
      A.saveResearch(db, { student_id: id, patch: patch }, ctx);
      if (kind === 'extended' || kind === 'extended2') A.addExtension(db, { student_id: id, months: 6, order_no: order('ت'), order_date: add(start, 12 * Y, -15) }, ctx);
      if (kind === 'extended2') A.addExtension(db, { student_id: id, months: 6, order_no: order('ت'), order_date: add(start, 12 * Y + 6, -15) }, ctx);
      if (kind === 'postponed') A.addEvent(db, { student_id: id, new_status: 'مؤجل', postpone_type: 'كورس', reason: 'ظرف صحي', order_no: order('د'), order_date: add(todayIso, 0, -12) }, ctx);
    }
  });
  // A few issued letters, dated in the past weeks, so the pages and the letters list are not empty.
  var types = (db.letter_types || []).map(function (t) { return t.name; }).filter(Boolean);
  var plainType = ((db.letter_types || []).filter(function (t) { return t.name && !t.linked_step; })[0] || {}).name;
  if (types.length) {
    for (var k = 0; k < 40; k++) {
      var sid = ids[Math.floor(rnd() * ids.length)];
      var letter = { student_id: sid, letter_type: pick(types), recipient: pick(['رئاسة الجامعة', 'قسم الدراسات العليا', 'مديرية التربية', 'دائرة الصحة', '']), extras: {} };
      // the language-evaluator letter waits for the research to open; such a student gets a plain letter instead
      try { A.logLetter(db, letter, ctx); } catch (e) { letter.letter_type = plainType; A.logLetter(db, letter, ctx); }
      db.letters[db.letters.length - 1].issued_at = add(todayIso, 0, -Math.floor(rnd() * 60)) + ' 10:' + String(10 + Math.floor(rnd() * 49));
    }
  }
  return ids;
}

if (typeof module !== 'undefined') module.exports = { buildPractice, PRACTICE_PLAN };
