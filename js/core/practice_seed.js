// 100 fictional students for trying the system by hand before handover: every degree and every situation
// (courses, resit, comprehensive exam, research, ending within three months, ended without extension, extended,
// defended, graduated, postponed, withdrawn, transferred, terminated, returned). They are made through the real
// actions, so statuses, end dates and alerts come out exactly as for real students; their ids are returned so the
// host can add them to demo_ids and «مسح البيانات الوهمية» removes them with everything recorded for them.
var _PS = (typeof require !== 'undefined' && typeof module !== 'undefined')
  ? Object.assign({}, require('./dates.js'), require('./records.js'), require('./actions.js'))
  : { addMonths: addMonths, listsFromRows: listsFromRows, createActions: createActions, examinerKey: examinerKey, defenseClashes: defenseClashes };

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
      if (late && patch.lang_delivery_date && chance(0.7)) { patch.sci_evaluator = pick(SUP); patch.sci_delivery_date = add(start, 12 * Y - 3); patch.sci_grade = pick(['جيد جداً', 'امتياز', 'جيد']); }
      if (kind === 'defended' || kind === 'graduated') {
        if (!patch.lang_evaluator) { patch.english_letter_no = patch.english_letter_no || order('ل'); patch.english_letter_date = patch.english_letter_date || add(start, 9); patch.lang_evaluator = pick(SUP); patch.lang_delivery_date = add(start, 12 * Y - 4); }
        if (!patch.sci_evaluator && degree !== 'دبلوم عالي') { patch.sci_evaluator = pick(SUP); patch.sci_delivery_date = add(start, 12 * Y - 3); patch.sci_grade = 'جيد جداً'; }
      }
      A.saveResearch(db, { student_id: id, patch: patch }, ctx);
      if (kind === 'defended' || kind === 'graduated') {
        // a defense already held, as recorded before the defense files (old records): written into the research row
        var row = db.research.filter(function (x) { return x.student_id === id; })[0];
        row.defense_order = order('م'); row.defense_order_date = add(start, 12 * Y - 2);
        row.defense_date = kind === 'defended' ? add(todayIso, 0, -10 - i * 7) : add(start, 12 * Y - 1);
        var after = {};
        if (kind === 'graduated') { after.grad_order = order('خ'); after.grad_order_date = add(start, 12 * Y + 1); }
        // the graduates mostly have their grades and final grade; the defended ones wait for the office to enter them
        if (kind === 'graduated' && chance(0.75)) { after.courses_avg = String(70 + Math.floor(rnd() * 250) / 10); after.defense_grade = String(75 + Math.floor(rnd() * 23)); }
        A.saveResearch(db, { student_id: id, patch: after }, ctx);   // also brings the status up to date
      }
      if (kind === 'extended' || kind === 'extended2') A.addExtension(db, { student_id: id, months: 6, order_no: order('ت'), order_date: add(start, 12 * Y, -15) }, ctx);
      if (kind === 'extended2') A.addExtension(db, { student_id: id, months: 6, order_no: order('ت'), order_date: add(start, 12 * Y + 6, -15) }, ctx);
      if (kind === 'postponed') A.addEvent(db, { student_id: id, new_status: 'مؤجل', postpone_type: 'كورس', reason: 'ظرف صحي', order_no: order('د'), order_date: add(todayIso, 0, -12) }, ctx);
    }
  });
  practiceDefenses(db, ids, todayIso, ctx, A, add, rnd, SUP);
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

// ---- Defense files (ست إيمان): fictional examiners, and among this batch's research students one file at every stage,
// one more defense on the same day accepted as a clash, and a diploma sharing that day (allowed). The examiners made here
// are remembered in the setting demo_examiners, so «مسح البيانات الوهمية» removes them too; a second batch reuses them.
var PRACTICE_EXAMINERS = [
  ['سامر خليل إبراهيم', 'أستاذ', 'ذكاء اصطناعي'], ['نادية فاروق عبد الله', 'أستاذ مساعد', 'شبكات الحاسوب'], ['ياسر محمود حسن', 'أستاذ مساعد', 'هندسة البرمجيات'],
  ['هدى سالم يوسف', 'مدرس', 'معالجة الصور'], ['عمر زكي داود', 'أستاذ', 'أمنية المعلومات', 'جامعة الموصل/كلية الهندسة'], ['رنا عادل جاسم', 'أستاذ مساعد', 'تنقيب البيانات'],
  ['باسل نزار علي', 'مدرس', 'نظم التشغيل'], ['سهى مازن طه', 'أستاذ مساعد', 'الحوسبة السحابية', 'جامعة تكنولوجيا المعلومات والاتصالات'], ['خالد وليد سعيد', 'أستاذ', 'التحليل العددي'],
  ['لمى ثامر يحيى', 'مدرس', 'الإحصاء'], ['فراس هاني صالح', 'أستاذ مساعد', 'نظرية البيان'], ['دينا كمال أحمد', 'مدرس', 'الجبر'],
  ['مروان عصام شاكر', 'أستاذ مساعد', 'الرؤية الحاسوبية'], ['ريم فائق حمودي', 'مدرس', 'قواعد البيانات'], ['أيمن سعدي نوري', 'أستاذ', 'المعادلات التفاضلية', 'جامعة بغداد/كلية العلوم'],
  ['شذى رافع محمود', 'أستاذ مساعد', 'التعلم العميق'], ['وسام قحطان عباس', 'مدرس', 'الشبكات اللاسلكية'], ['ميساء طلال يونس', 'أستاذ مساعد', 'التشفير']];
var _TITLE_OF = [[/^أ\.د\./, 'أستاذ'], [/^أ\.م\.د\./, 'أستاذ مساعد'], [/^م\.د\./, 'مدرس']];
function practiceDefenses(db, ids, todayIso, ctx, A, add, rnd, SUP) {
  var OUR = 'جامعة الموصل/كلية علوم الحاسوب والرياضيات', made = [];
  var find = function (name) { var k = _PS.examinerKey(name); return (db.examiners || []).filter(function (e) { return _PS.examinerKey(e.name) === k; })[0]; };
  var ensure = function (name, title, specialty, place) {
    var e = find(name); if (e) return e;
    e = A.saveExaminer(db, { name: name.replace(/^\s*(?:(?:أ|م|د)\.\s*)+/, ''), degree: 'دكتوراه', title: title, specialty: specialty, workplace: place || OUR }, ctx);
    made.push(e.id); return e;
  };
  SUP.forEach(function (n) { var t = _TITLE_OF.filter(function (x) { return x[0].test(n); })[0]; ensure(n, t ? t[1] : 'أستاذ مساعد', 'علوم الحاسوب'); });
  var pool = PRACTICE_EXAMINERS.map(function (x) { return ensure(x[0], x[1], x[2], x[3]); });
  if (made.length) {
    var cur = db.settings.filter(function (r) { return r.key === 'demo_examiners'; })[0];
    if (!cur) { cur = { key: 'demo_examiners', value: '' }; db.settings.push(cur); }
    cur.value = (cur.value ? cur.value + ',' : '') + made.join(',');
  }
  var mine = db.students.filter(function (s) { return ids.indexOf(s.id) >= 0 && s.status === 'مرحلة البحث'; });
  var big = mine.filter(function (s) { return s.degree !== 'دبلوم عالي'; }), dip = mine.filter(function (s) { return s.degree === 'دبلوم عالي'; })[0];
  var workday = function (iso) { while ([5, 6].indexOf(new Date(iso + 'T12:00:00Z').getUTCDay()) >= 0) iso = add(iso, 0, 1); return iso; };
  var start = Math.floor(rnd() * pool.length);
  var takeFrom = function (n, not) { var out = []; for (var i = 0; out.length < n && i < pool.length * 2; i++) { var e = pool[(start + i) % pool.length]; if (not.indexOf(e.id) < 0 && out.indexOf(e.id) < 0) out.push(e.id); } start += n; return out; };
  var day = workday(add(todayIso, 0, 16 + Math.floor(rnd() * 5)));
  // level: 1 dossier, 2 defense committee, 3 plagiarism committee, 4 department tick, 5 date, 6 order
  var onDay = {};   // people already on a committee on a given day: the next file that day takes others (no unintended clash)
  var file = function (s, level, date, allow) {
    var r = db.research.filter(function (x) { return x.student_id === s.id; })[0] || {};
    // the research steps the file needs, in their order
    if (s.thesis_lang === 'إنجليزية' && !r.english_letter_no) A.saveResearch(db, { student_id: s.id, patch: { english_letter_no: 'ل/' + (100 + Math.floor(rnd() * 800)), english_letter_date: add(todayIso, 0, -60) } }, ctx);
    if (!r.lang_delivery_date) A.saveResearch(db, { student_id: s.id, patch: { lang_evaluator: SUP[Math.floor(rnd() * SUP.length)], lang_delivery_date: add(todayIso, 0, -45) } }, ctx);
    if (!r.sci_evaluator && s.degree !== 'دبلوم عالي') A.saveResearch(db, { student_id: s.id, patch: { sci_evaluator: SUP[Math.floor(rnd() * SUP.length)], sci_delivery_date: add(todayIso, -1), sci_grade: 'جيد جداً' } }, ctx);
    A.saveDefense(db, { student_id: s.id, patch: { dossier_date: add(todayIso, 0, -20), dept_letter_no: String(200 + Math.floor(rnd() * 300)), dept_letter_date: add(todayIso, 0, -26), plag_ratio: String(5 + Math.floor(rnd() * 15)) } }, ctx);
    if (level < 2) return;
    var busy = (date && onDay[date]) || [], sup = (r.supervisor && find(r.supervisor)) || pool[0], n = { 'دبلوم عالي': 2, 'ماجستير': 3, 'دكتوراه': 5 }[s.degree];
    if (busy.indexOf(sup.id) >= 0) sup = db.examiners.filter(function (e) { return busy.indexOf(e.id) < 0; })[0];
    var others = takeFrom(n, busy.concat([sup.id]));

    A.saveCommittee(db, { student_id: s.id, kind: 'مناقشة', members: others.map(function (id, i) { return { examiner_id: id, role: i ? 'عضواً' : 'رئيساً' }; }).concat([{ examiner_id: sup.id, role: 'عضواً ومشرفاً' }]) }, ctx);
    if (level < 3) return;
    A.saveCommittee(db, { student_id: s.id, kind: 'استلال', members: takeFrom(2, others.concat([sup.id])).map(function (id) { return { examiner_id: id }; }) }, ctx);
    if (level < 4) return;
    A.saveDefense(db, { student_id: s.id, patch: { confirmed: true } }, ctx);
    if (level < 5) return;
    // a day already taken (an earlier batch) moves to the next free working day, unless this clash is the intended one
    while (!allow && _PS.defenseClashes(db, s.id, date).length) date = workday(add(date, 0, 1));
    A.saveDefense(db, { student_id: s.id, patch: { defense_date: date, defense_time: allow ? '11:00' : '09:00' }, allowClash: !!allow }, ctx);
    onDay[date] = busy.concat(others, [sup.id], onDay[date] || []);
    if (level < 6) return date;
    A.saveDefense(db, { student_id: s.id, patch: { defense_order: 'د/' + (500 + Math.floor(rnd() * 400)), defense_order_date: add(todayIso, 0, -2) } }, ctx);
    return date;
  };
  [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5, workday(add(todayIso, 0, 30))]].forEach(function (p) { if (big[p[0]]) file(big[p[0]], p[1], p[2]); });
  if (big[5]) day = file(big[5], 6, day);                 // a defense with its order …
  if (big[6]) file(big[6], 6, day, true);                 // … and another master/PhD the same day, accepted as a clash
  if (big[7]) file(big[7], 6, workday(add(todayIso, 0, 9)));
  if (big[8]) file(big[8], 6, workday(add(todayIso, 0, 40)));
  if (dip) file(dip, 6, day);                             // a diploma may share that day (other people)
}

if (typeof module !== 'undefined') module.exports = { buildPractice, PRACTICE_PLAN };
