// Fictional demo data, the same for the demo page and the real Google Sheet (cleared later with clearDemo).
var _DS = (typeof require !== 'undefined' && typeof module !== 'undefined') ? Object.assign({}, require('./dates.js'), require('./records.js'))
  : { addMonths: addMonths, listsToRows: listsToRows };

var DEMO_SETTINGS = [['years_دبلوم عالي', 1], ['years_ماجستير', 2], ['years_دكتوراه', 3], ['red_months', 3], ['yellow_months', 6],
  ['minister_months', 12], ['academic_year', '2026-2027'], ['full_degree_ماجستير', '{الشهادة} علوم في {التخصص}'],
  ['full_degree_دكتوراه', 'دكتوراه فلسفة في {التخصص}'], ['full_degree_دبلوم عالي', 'الدبلوم العالي في {التخصص}'],
  ['alert_email', ''], ['system_url', '']]
  .map(function (r) { return { key: r[0], value: String(r[1]) }; });
var DEMO_DEPTS = ['الأمن السيبراني', 'الذكاء الاصطناعي', 'علوم الحاسوب', 'البرمجيات', 'الرياضيات', 'الإحصاء والمعلوماتية',
  'بحوث العمليات والتقنيات الذكائية', 'الشبكات', 'تكنولوجيا الإعلام الرقمي'];
var DEMO_LISTS = { dept: DEMO_DEPTS, degree: ['دبلوم عالي', 'ماجستير', 'دكتوراه'], channel: ['عامة', 'خاصة', 'امتيازات'], gender: ['ذكر', 'أنثى'],
  thesis_lang: ['عربية', 'إنجليزية'], spec_exact: { 'الرياضيات': ['بحتة', 'حاسوبية'] } };
var DEMO_COLORS = ['#5b5bd6', '#0f8f86', '#7c4dde', '#d97706', '#e0457b', '#15936b', '#1f80c8'];
var DEMO_FILES = ['t1.docx', 't2.docx', 't3.docx', 't4.docx', 't5.docx', 't6.docx', 't7.docx'];
var DEMO_TYPES = [
  ['تأييد استمرار بالدراسة', '', '', 'رئاسة جامعة الموصل/ مديرية الاقسام الداخلية'],
  ['تأييد إجراء المناقشة', '', '', 'المديرية العامة لتربية نينوى'],
  ['تأييد إكمال المناقشة والتصحيحات', '', '', 'المديرية العامة لتربية نينوى/قسم الإشراف'],
  ['تسهيل مهمة', '', 'الغرض', 'مكتبة جامعة الموصل المركزية'],
  ['ترجمة المستخلص', '', '', 'مركز الترجمة في كلية الآداب'],
  ['تقويم لغوي', '4', '', 'مركز التقويم اللغوي'],
  ['إحالة فحص طبي', '', '', 'مستشفى ابن سينا التعليمي']
].map(function (t, i) { return { name: t[0], template_file_id: DEMO_FILES[i], linked_step: t[1], extra_fields: t[2], color: DEMO_COLORS[i], active: 'نعم', default_recipient: t[3], template_updated_at: '', template_updated_by: '' }; });
var DEMO_SYNONYMS = [['قيمة', 'spec_exact', 'بحث', 'بحتة'], ['قيمة', 'degree', 'دبلوم', 'دبلوم عالي'], ['قيمة', 'degree', 'الماجستير', 'ماجستير'],
  ['قيمة', 'degree', 'الدكتوراه', 'دكتوراه'], ['قيمة', 'channel', 'القناة العامة', 'عامة'], ['قيمة', 'channel', 'النفقة الخاصة', 'خاصة'],
  ['قيمة', 'gender', 'انثى', 'أنثى'], ['عمود', 'name', 'اسم الطالب', ''], ['عمود', 'start_date', 'تاريخ المباشرة بالدراسة', '']]
  .map(function (r) { return { kind: r[0], field: r[1], alias: r[2], canonical: r[3] }; });
var DEMO_USERS = [['عمر', '1234'], ['ميادة', '1111'], ['ايمان', '2222']];

// [name, gender, mother, dept, degree, spec, channel, start (months from today), thesis language, scenario]
var DEMO_SEED = [
  ['أحمد سالم يونس الحمداني', 'ذكر', 'زينب علي', 'علوم الحاسوب', 'ماجستير', '', 'عامة', -3, 'عربية', 'courses'],
  ['نور هشام عبد الله الطائي', 'أنثى', 'هدى محمد', 'علوم الحاسوب', 'ماجستير', '', 'خاصة', -3, 'إنجليزية', 'courses'],
  ['مصطفى عادل حسن العبيدي', 'ذكر', 'سعاد حمد', 'الرياضيات', 'ماجستير', 'بحتة', 'عامة', -3, 'عربية', 'courses'],
  ['رغد فارس محمود الجبوري', 'أنثى', 'ليلى أحمد', 'الرياضيات', 'دكتوراه', 'حاسوبية', 'عامة', -3, 'عربية', 'courses'],
  ['يوسف ماهر صالح النعيمي', 'ذكر', 'منى خليل', 'الإحصاء والمعلوماتية', 'دبلوم عالي', '', 'امتيازات', -3, 'عربية', 'courses'],
  ['سارة وليد إبراهيم السبعاوي', 'أنثى', 'أمل يونس', 'البرمجيات', 'ماجستير', '', 'عامة', -3, 'إنجليزية', 'courses'],
  ['حسين طارق جاسم الدليمي', 'ذكر', 'خديجة عمر', 'الذكاء الاصطناعي', 'ماجستير', '', 'خاصة', -3, 'عربية', 'courses'],
  ['آمنة رعد يحيى الحديدي', 'أنثى', '', 'الإحصاء والمعلوماتية', 'ماجستير', '', 'عامة', -3, 'عربية', 'incomplete'],
  ['تبارك حيدر كريم الموسوي', 'أنثى', 'إيمان سعيد', 'البرمجيات', 'دبلوم عالي', '', 'عامة', -2, 'عربية', 'courses'],
  ['مهند زياد ثابت العكيدي', 'ذكر', 'سميرة ناظم', 'الذكاء الاصطناعي', 'دكتوراه', '', 'عامة', -2, 'إنجليزية', 'courses'],
  ['زيد نبيل عزيز الشمري', 'ذكر', 'رجاء حسن', 'علوم الحاسوب', 'دكتوراه', '', 'عامة', -14, 'إنجليزية', 'exam'],
  ['أسامة رافع نوري الزبيدي', 'ذكر', 'انتصار جمال', 'الرياضيات', 'دكتوراه', 'بحتة', 'عامة', -20, 'عربية', 'phdResearch'],
  ['هبة قاسم أحمد الصفار', 'أنثى', 'نجلاء صبحي', 'البرمجيات', 'ماجستير', '', 'عامة', -19, 'إنجليزية', 'englishNoLetter'],
  ['علي حازم محمد الراوي', 'ذكر', 'سهى عبد الكريم', 'علوم الحاسوب', 'ماجستير', '', 'عامة', -22, 'عربية', 'red'],
  ['مريم أنس يوسف العزاوي', 'أنثى', 'بشرى فاضل', 'الرياضيات', 'دبلوم عالي', 'حاسوبية', 'عامة', -10, 'عربية', 'redDiploma'],
  ['خالد مازن شاكر الحيالي', 'ذكر', 'ابتسام ذنون', 'الإحصاء والمعلوماتية', 'ماجستير', '', 'خاصة', -25, 'عربية', 'expired'],
  ['ريم ثامر داود الحسيني', 'أنثى', 'وفاء نزار', 'الذكاء الاصطناعي', 'ماجستير', '', 'عامة', -23, 'عربية', 'ext6'],
  ['بلال سعد الله فتحي الأغا', 'ذكر', 'ميسون طه', 'علوم الحاسوب', 'ماجستير', '', 'عامة', -36, 'عربية', 'minister'],
  ['دعاء صباح جميل البكري', 'أنثى', 'ندى رياض', 'الرياضيات', 'ماجستير', 'بحتة', 'عامة', -15, 'عربية', 'continuity'],
  ['أنس جلال عمر القيسي', 'ذكر', 'سلوى عدنان', 'البرمجيات', 'دكتوراه', '', 'عامة', -8, 'عربية', 'postponed'],
  ['لمى فراس غانم العمري', 'أنثى', 'رشا موفق', 'علوم الحاسوب', 'ماجستير', '', 'امتيازات', -23, 'عربية', 'defenseLate'],
  ['إسراء معن سالم الكبيسي', 'أنثى', 'غادة وعد', 'الرياضيات', 'دكتوراه', 'حاسوبية', 'عامة', -34, 'إنجليزية', 'discussed'],
  ['فهد حامد عبد الرحمن السامرائي', 'ذكر', 'حنان شهاب', 'الإحصاء والمعلوماتية', 'ماجستير', '', 'عامة', -26, 'عربية', 'graduated'],
  ['سيف عماد خليل الجميلي', 'ذكر', 'عواطف بشير', 'الذكاء الاصطناعي', 'دبلوم عالي', '', 'خاصة', -11, 'عربية', 'terminated']
];
var DEMO_TITLES = ['تحسين خوارزميات الجدولة باستخدام التعلم المعزز', 'نمذجة إحصائية لبيانات الأمطار في محافظة نينوى',
  'كشف التسلل في الشبكات باستخدام التعلم العميق', 'حلول عددية لمعادلات تفاضلية جزئية غير خطية', 'تصنيف الصور الطبية بالشبكات الالتفافية'];
var DEMO_SUPS = ['أ.د. محمد عبد الله الحمداني', 'أ.م.د. سناء يونس الطائي', 'م.د. رياض خالد العبيدي', 'أ.م.د. هالة صبري الدباغ'];


function _demoPassed(stamp) { return { attempt: 1, course1: 'ناجح', course2: 'ناجح', round2: '', entered_at: stamp(), entered_by: 'عمر' }; }

// Returns every sheet as rows. Students' computed columns are filled afterwards by recomputeAll.
function buildDemo(TODAY, stamp) {
  var m = function (n) { return _DS.addMonths(TODAY, n); };
  var d = function (n) { var t = new Date(TODAY + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  var passed = function () { return _demoPassed(stamp); };
  var db = { students: [], courses: [], exams: [], research: [], extensions: [], events: [], letters: [], audit: [],
    settings: DEMO_SETTINGS.map(function (r) { return Object.assign({}, r); }), lists: _DS.listsToRows(DEMO_LISTS),
    synonyms: DEMO_SYNONYMS.map(function (r) { return Object.assign({}, r); }), letter_types: DEMO_TYPES.map(function (t) { return Object.assign({}, t); }),
    users: DEMO_USERS.map(function (u) { return { name: u[0], pin: u[1], state: 'فعّال', last_login: '' }; }),
    recipients: DEMO_TYPES.map(function (t) { return { name: t.default_recipient, uses: 1 }; }) };
  var seq = {};
  DEMO_SEED.forEach(function (r, i) {
    var start = m(r[7]), y = start.slice(0, 4);
    seq[y] = (seq[y] || 0) + 1;
    var id = 'GS-' + y + '-' + String(seq[y]).padStart(3, '0'), sc = r[9];
    var s = { id: id, name: r[0], gender: r[1], mother: r[2], dept: r[3], degree: r[4], spec_general: r[3], spec_exact: r[5] || r[3],
      channel: r[6], admit_year: (+start.slice(5, 7) >= 7 ? y + '/' + (+y + 1) : (+y - 1) + '/' + y), start_date: start, thesis_lang: r[8],
      status: 'مرحلة الكورسات', continuity: '', incomplete: sc === 'incomplete' ? 'نعم' : '', notes: '', created_at: stamp(), updated_at: stamp(), updated_by: 'عمر' };
    var R = { student_id: id, updated_at: stamp(), updated_by: 'عمر' }, title = DEMO_TITLES[i % DEMO_TITLES.length], sup = DEMO_SUPS[i % DEMO_SUPS.length];
    var research = function (step) {
      R.title = title; R.supervisor = sup; R.supervision_date = m(r[7] + (s.degree === 'دبلوم عالي' ? 5 : 11));
      if (step >= 4) { R.lang_evaluator = 'مركز التقويم اللغوي'; R.lang_delivery_date = d(-60); }
      if (step >= 5 && s.degree !== 'دبلوم عالي') { R.sci_evaluator = 'أ.د. نزار جميل الحمداني'; R.sci_delivery_date = d(-40); }
      if (step >= 6) { R.defense_order = '3/7/' + (300 + i); R.defense_order_date = d(-20); }
    };
    if (sc !== 'courses' && sc !== 'incomplete' && sc !== 'postponed' && sc !== 'terminated' && sc !== 'continuity') db.courses.push(Object.assign(passed(), { student_id: id }));
    if (sc === 'phdResearch' || sc === 'discussed') db.exams.push({ student_id: id, attempt: 1, exam_date: m(r[7] + 13), result: 'ناجح', entered_at: stamp(), entered_by: 'عمر' });
    if (sc === 'phdResearch') research(1);
    if (sc === 'englishNoLetter') research(1);
    if (sc === 'red') { research(5); R.new_title = 'تحسين جدولة المهام في الحوسبة السحابية باستخدام التعلم المعزز'; R.title_change_order = '3/7/118'; R.title_change_order_date = d(-90); }
    if (sc === 'redDiploma') research(4);
    if (sc === 'expired') research(1);
    if (sc === 'ext6') { research(4); db.extensions.push({ student_id: id, seq: 1, months: 6, from_date: m(r[7] + 24), to_date: m(r[7] + 30), order_no: '3/7/2290', order_date: d(-35), minister_exception: '', entered_at: d(-35) + 'T09:00:00Z', entered_by: 'ميادة' }); }
    if (sc === 'minister') {
      research(5);
      [[12, -360], [3, -20]].forEach(function (x, k) {
        var from = k ? m(r[7] + 36) : m(r[7] + 24);
        db.extensions.push({ student_id: id, seq: k + 1, months: x[0], from_date: from, to_date: _DS.addMonths(from, x[0]), order_no: '3/7/' + (1500 + k), order_date: d(x[1]),
          minister_exception: k ? 'نعم' : '', entered_at: d(x[1]) + 'T09:00:00Z', entered_by: 'عمر' });
      });
    }
    if (sc === 'continuity') {
      db.courses.push({ student_id: id, attempt: 1, course1: 'ناجح', course2: 'مكمل', round2: 'راسب', entered_at: d(-120) + 'T09:00:00Z', entered_by: 'عمر' });
      db.events.push({ student_id: id, prev_status: 'مرحلة الكورسات', new_status: 'مرقّن قيده', reason: 'رسوب في الدور الثاني', order_no: '3/7/870', order_date: d(-100), entered_at: d(-100) + 'T09:00:00Z', entered_by: 'عمر' });
      db.events.push({ student_id: id, prev_status: 'مرقّن قيده', new_status: 'عائد بالاستمرارية', reason: 'أمر جامعي بالعودة', order_no: 'ج/2214', order_date: d(-30), entered_at: d(-30) + 'T09:00:00Z', entered_by: 'عمر' });
      Object.assign(s, { continuity: 'نعم', continuity_order: 'ج/2214', continuity_order_date: d(-30) });
    }
    if (sc === 'postponed') {
      db.events.push({ student_id: id, prev_status: 'مرحلة الكورسات', new_status: 'مؤجل', reason: 'ظرف صحي', order_no: '3/7/905', order_date: d(-50), postpone_type: 'سنة', postpone_months: 12, entered_at: d(-50) + 'T09:00:00Z', entered_by: 'ايمان' });
      Object.assign(s, { status: 'مؤجل', stage_before_postpone: 'مرحلة الكورسات' });
    }
    if (sc === 'defenseLate') { research(6); R.defense_date = d(45); }
    if (sc === 'discussed') { research(6); R.english_letter_no = '3/7/611'; R.english_letter_date = d(-400); R.defense_date = d(-10); }
    if (sc === 'graduated') { research(6); R.defense_date = d(-60); R.grad_order = '3/7/4410'; R.grad_order_date = d(-20);
      db.extensions.push({ student_id: id, seq: 1, months: 3, from_date: m(-2), to_date: m(1), order_no: '3/7/1980', order_date: d(-80), minister_exception: '', entered_at: d(-80) + 'T09:00:00Z', entered_by: 'عمر' }); }
    if (sc === 'terminated') {
      db.courses.push({ student_id: id, attempt: 1, course1: 'مكمل', course2: 'ناجح', round2: 'راسب', entered_at: d(-40) + 'T09:00:00Z', entered_by: 'عمر' });
      db.events.push({ student_id: id, prev_status: 'مرحلة الكورسات', new_status: 'مرقّن قيده', reason: 'رسوب في الدور الثاني', order_no: '3/7/1022', order_date: d(-25), entered_at: d(-25) + 'T09:00:00Z', entered_by: 'عمر' });
      s.status = 'مرقّن قيده';
    }
    db.students.push(s);
    if (R.title) db.research.push(R);
  });
  db.letters.push({ id: 'L-1', student_id: db.students[13].id, letter_type: 'تأييد استمرار بالدراسة', recipient: DEMO_TYPES[0].default_recipient, issued_at: d(-12) + 'T10:00:00Z', issued_by: 'ميادة', letter_no: '3/7/2501', notes: '' });
  db.settings.push({ key: 'demo_ids', value: db.students.map(function (s) { return s.id; }).join(',') });
  return db;
}

if (typeof module !== 'undefined') module.exports = { buildDemo, DEMO_LISTS, DEMO_TYPES, DEMO_SETTINGS, DEMO_SYNONYMS };
