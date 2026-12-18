// One student's page: data, courses, PhD exam, research steps, extensions, status events and letters.
var STEPS = [
  [1, 'العنوان والمشرف', ['title', 'supervisor', 'supervisor2', 'supervision_date']],
  [2, 'تغيير العنوان (إن وُجد)', ['new_title', 'title_change_order', 'title_change_order_date']],
  [3, 'كتاب الكتابة بالإنجليزية', ['english_letter_no', 'english_letter_date']],
  [4, 'التسليم للمقيّم اللغوي', ['lang_evaluator', 'lang_delivery_date']],
  [5, 'التسليم للمقيّم العلمي', ['sci_evaluator', 'sci_delivery_date', 'sci_grade']],
  [6, 'الأمر الإداري والمناقشة', ['defense_order', 'defense_order_date', 'defense_date']],
  [7, 'أمر التخرج', ['grad_order', 'grad_order_date']]
];
var BASIC_FIELDS = ['name', 'gender', 'mother', 'dept', 'degree', 'spec_exact', 'channel', 'admit_year', 'admit_order', 'admit_order_date', 'start_date',
  'thesis_lang', 'birth_year', 'prev_avg', 'job', 'hire_date', 'address', 'notes'];
var DATE_FIELDS = /date$|_date/;
// The basic data as an information sheet: groups of three label/value pairs per row; long fields take a whole row.
var INFO_GROUPS = [['البيانات الدراسية', ['degree', 'dept', 'spec_exact', 'channel', 'admit_year', 'start_date', 'admit_order', 'admit_order_date', 'thesis_lang']],
  ['البيانات الشخصية', ['gender', 'mother', 'birth_year'], ['address']], ['الوظيفة والمؤهل السابق', ['job', 'hire_date', 'prev_avg'], ['notes']]];

Views.student = async function (el, id) {
  var d = await Api.call('getStudent', { id: id }), s = d.student, t = d.timeline, R = d.research || {}, today = App.today();
  var T = function (k) { return App.title('students', k); }, TR = function (k) { return App.title('research', k); };
  var val = function (k, v) { return v ? (DATE_FIELDS.test(k) ? UI.fmt(v) : UI.esc(v)) : '<span class="muted">—</span>'; };
  var rules = researchStepRules(s, R, today), phd = s.degree === 'دكتوراه';
  // Research steps open only after the courses (and the comprehensive exam for a PhD), from the records.
  var closed = researchClosedReason(s, d.courses, d.exams);
  var inCourses = ['مرحلة الكورسات', 'عائد بالاستمرارية'].indexOf(s.status) >= 0;
  // Terminated by the program, and nothing recorded since: after round 2 of the courses (ترقين or a return with an
  // extension) or after failing the comprehensive exam twice (a mandatory return on the first start, no extension).
  var kind = pendingDecisionKind(s, d.events), autoFail = !!kind, examFail = kind === 'exam', backLeft = continuityReturnsLeft(s, d.events);
  var examLeft = examAttemptsLeft(s, d.exams, d.events);
  var lastExam = d.exams.reduce(function (x, e) { return !x || Number(e.attempt) > Number(x.attempt) ? e : x; }, null);
  var examEditable = !!lastExam && s.status !== 'خريج' && (examFail || examLeft < 2);
  var lastBack = d.events.filter(function (e) { return e.new_status === 'عائد بالاستمرارية'; }).slice(-1)[0];
  var backAfterExam = !!lastBack && (d.events[d.events.indexOf(lastBack) - 1] || {}).reason === EXAM_FAIL_REASON;
  var visible = STEPS.filter(function (st) { return rules.visibleSteps.indexOf(st[0]) >= 0; });
  var done = function (st) { return !!R[st[2][st[0] === 6 ? 2 : 0]] || (st[0] === 6 && !!R.defense_order); };
  var next = visible.filter(function (st) { return st[0] !== 2 && !done(st); })[0];
  var extInfo = t.extMonths ? 'المدة الأصلية تنتهي ' + UI.fmt(t.originalEnd) + '، ومُدِّدت ' + UI.months(t.extMonths) : 'بلا تمديد';
  // A graduate (graduation order, or the final grade after the defense) gets no extension and no status change.
  var grad = s.status === 'خريج';
  var statusOpts = grad || examFail ? [] : s.status === 'مؤجل' ? ['عودة من التأجيل'] : s.status === 'مرقّن قيده' ? (backLeft ? ['عائد بالاستمرارية'] : []) :
    ['مؤجل', 'مرقّن قيده', 'منسحب', 'منقول'];

  el.innerHTML = '<div class="stu">' +
    '<div class="hero"><section class="panel"><div class="who-card"><span class="who-ic" aria-hidden="true">' + Icon('cap', 44) + '</span><div style="flex:1">' +
    '<h1>' + UI.esc(s.name) + '</h1>' +
    '<div class="meta">' + UI.pill(s.status) + [s.degree, s.dept, s.spec_exact !== s.dept ? s.spec_exact : '', s.channel ? 'قناة ' + s.channel : ''].filter(Boolean).map(function (x) {
      return '<span class="pill plain dead">' + UI.esc(x) + '</span>'; }).join('') +
    (s.incomplete === 'نعم' ? '<span class="pill warn">ناقص: ' + [!s.gender ? 'الجنس' : '', !s.mother ? 'اسم الأم' : ''].filter(Boolean).join('، ') + '</span>' : '') +
    (s.special_case === 'نعم' ? '<span class="pill bad">استثناء الوزير</span>' : '') + '</div>' +
    '<div class="row"><a class="btn pri" href="#letters-' + encodeURIComponent(s.id) + '">' + Icon('file', 17) + 'إصدار كتاب</a>' +
    '<button class="btn" id="b-edit">' + Icon('edit', 17) + 'تعديل البيانات</button>' + (statusOpts.length ? '<button class="btn" id="b-status">' + Icon('swap', 17) + 'تغيير الحالة</button>' : '') + '</div></div></div></section>' +
    '<section class="panel tl"><span class="small">' + (grad ? 'الحالة' : 'المدة المتبقية') + '</span><div class="big">' + (grad ? '<span class="rem c-green" style="font-size:26px">تخرّج' +
      (R.final_grade ? '، المعدل <span class="num">' + UI.esc(R.final_grade) + '</span>' : '') + '</span>' : UI.remHtml(t, s).replace('class="rem', 'style="font-size:26px" class="rem')) + '</div>' +
    UI.bar(t, s, today) + '<div class="ends"><span>المباشرة ' + UI.fmt(s.start_date) + '</span><span>تنتهي ' + UI.fmt(t.currentEnd) + '</span></div>' +
    '<p class="small" style="margin:12px 0 0">' + extInfo + (t.postponeMonths ? '، وأُضيف ' + UI.months(t.postponeMonths) + ' تأجيلاً' : '') + '</p></section></div>' +

    // Failed the second round: the office decides here, ترقين (end of the relationship) or a return with continuity.
    (examFail ? '<section class="panel decide" role="alert"><h2>' + Icon('alert', 20) + 'رسب في الامتحان الشامل مرتين: ' + (backLeft ? 'سجّل العودة بالاستمرارية' : 'يجب اتخاذ قرار') + '</h2>' +
      (backLeft ? '<p>قيد الطالب مرقّن الآن، والعودة بالاستمرارية إجبارية وعلى أول مباشرة، بلا تمديد. بعدها يمتحن من جديد بمحاولتين. بقي له حق العودة ' + (backLeft === 2 ? 'مرتين' : 'مرة واحدة') + '.</p>' +
        '<div class="row"><button class="btn pri" id="d-back">عودة بالاستمرارية على أول مباشرة (' + (backLeft === 2 ? 'المرة الأولى' : 'المرة الثانية والأخيرة') + ')</button></div>'
        : '<p>عاد الطالب بالاستمرارية مرتين، وهذا هو الحد، فلا يبقى إلا ترقين القيد وإنهاء العلاقة.</p><div class="row"><button class="btn danger" id="d-end">ترقين القيد وإنهاء العلاقة</button></div>') +
      '<p class="muted small">إذا أُدخلت النتيجة خطأً، صحّحها من «تعديل» في قسم الامتحان الشامل فيعود الطالب إلى مرحلته.</p></section>' : '') +
    (autoFail && !examFail ? '<section class="panel decide" role="alert"><h2>' + Icon('alert', 20) + 'رسب في الدور الثاني: يجب اتخاذ قرار</h2>' +
      (backLeft ? '<p>قيد الطالب مرقّن الآن. اختر أحد الأمرين حسب الأمر الجامعي. بقي له حق العودة بالاستمرارية ' + (backLeft === 2 ? 'مرتين' : 'مرة واحدة') + '.</p>'
        : '<p>عاد الطالب بالاستمرارية مرتين، وهذا هو الحد، فلا يبقى إلا ترقين القيد وإنهاء العلاقة.</p>') + '<div class="row">' +
      '<button class="btn danger" id="d-end">ترقين القيد وإنهاء العلاقة</button>' +
      (backLeft ? '<button class="btn pri" id="d-back">عائد بالاستمرارية مع تمديد (' + (backLeft === 2 ? 'المرة الأولى' : 'المرة الثانية والأخيرة') + ')</button>' : '') + '</div>' +
      '<p class="muted small">إذا أُدخلت النتيجة خطأً، صحّحها من «تعديل النتيجة» في قسم نتائج الكورسات فيعود الطالب إلى مرحلته.</p></section>' : '') +
    '<section class="panel"><h2>البيانات الأساسية</h2><div class="info">' + INFO_GROUPS.map(function (g) {
      var cell = function (k, wide) { return '<div class="it' + (wide ? ' wide' : '') + '"><span>' + T(k) + '</span><div>' + val(k, s[k]) + '</div></div>'; };
      return '<div class="info-h">' + g[0] + '</div>' + g[1].map(function (k) { return cell(k); }).join('') + (g[2] || []).map(function (k) { return cell(k, true); }).join(''); }).join('') +
      '</div></section>' +

    '<section class="panel sec"><div class="panel-h"><h2>نتائج الكورسات</h2>' +
    (inCourses || (!d.courses.length && !examFail) || kind === 'courses' ? '<button class="btn sm" id="b-course">' + Icon(kind === 'courses' ? 'edit' : 'plus', 16) + (kind === 'courses' ? 'تعديل النتيجة' : 'تسجيل نتيجة') + '</button>' : '') + '</div>' +
    (d.courses.length ? '<div class="info">' + d.courses.map(function (c) {
      var passed = c.course1 === 'ناجح' && c.course2 === 'ناجح';
      return '<div class="info-h">المحاولة ' + ordF(c.attempt) + '</div>' + box('الكورس الأول', res(c.course1)) + box('الكورس الثاني', res(c.course2)) +
        box('الدور الثاني', c.round2 ? res(c.round2) : '<span class="muted">' + (passed ? 'لا يحتاج' : '—') + '</span>'); }).join('') + '</div>'
      : '<p class="empty">لم تُسجّل نتائج بعد.</p>') +
    (s.continuity === 'نعم' && !backAfterExam ? '<p class="muted" style="font-size:13.5px">عاد بالاستمرارية بالأمر ' + UI.esc(s.continuity_order || '') + ' في ' + UI.fmt(s.continuity_order_date) + ' — يجب أن يأخذ تمديداً.</p>' : '') +
    (phd ? '<div class="sec"><div class="panel-h"><h2>الامتحان الشامل</h2>' +
      (s.status === 'الامتحان الشامل' ? '<button class="btn sm" id="b-exam">' + Icon('plus', 16) + 'تسجيل امتحان</button>' : '') + '</div>' +
      (backAfterExam ? '<p class="muted" style="font-size:13.5px">عاد بالاستمرارية على أول مباشرة بالأمر ' + UI.esc(lastBack.order_no || '') + ' في ' + UI.fmt(lastBack.order_date) + '، بلا تمديد، بعد الرسوب في الامتحان الشامل مرتين.</p>' : '') +
      (s.status === 'الامتحان الشامل' ? '<p class="muted exam-left" style="font-size:13.5px">' + (examLeft === 2 ? 'للطالب محاولتان.' : 'بقيت محاولة واحدة، والرسوب فيها يرقّن القيد ويوجب العودة بالاستمرارية على أول مباشرة.') + '</p>' : '') +
      (d.exams.length ? '<div class="info">' + d.exams.map(function (x) {
        return '<div class="info-h">المحاولة ' + ordF(x.attempt) + (examEditable && x === lastExam ? ' <button class="btn sm" id="b-exam-edit">' + Icon('edit', 15) + 'تعديل</button>' : '') + '</div>' +
          box('تاريخ الامتحان', '<span class="num">' + UI.fmt(x.exam_date) + '</span>') + box('النتيجة', res(x.result)); }).join('') + '</div>'
        : '<p class="empty">بعد اجتياز الكورسات وقبل البحث. للطالب محاولتان، والرسوب في الثانية يرقّن القيد ويوجب العودة بالاستمرارية على أول مباشرة.</p>') + '</div>' : '') +
    '</section>' +

    '<section class="panel sec"><h2>مرحلة البحث</h2>' + (closed ? '<p class="muted research-closed">' + closed + '.</p>' : '') +
    '<ol class="steps">' + visible.map(function (st, i) {
      // a step waiting for the one before it shows why (the server refuses the same)
      var why = rules.blocked[st[0]], cls = done(st) ? 'done' : (!closed && st === next ? 'next' : ''), blocked = !closed && !!why && !done(st);
      if (blocked) cls = 'blocked';
      return '<li class="' + cls + '"><span class="dot">' + (done(st) ? '✓' : i + 1) + '</span><div><div class="row" style="justify-content:space-between"><b>' + st[1] + '</b>' +
        // the order and the defense are recorded in the defense file only (dossier, committees, confirmation, date, order)
        (closed ? '' : st[0] === 6 ? '<a class="btn sm" id="b-dfile" href="#dfile-' + UI.esc(s.id) + '">' + Icon('file', 16) + 'ملف المناقشة</a>' :
          '<button class="btn sm" data-step="' + st[0] + '"' + (blocked ? ' disabled title="' + UI.esc(why) + '"' : '') + '>' + (done(st) ? 'تعديل' : 'تسجيل') + '</button>') + '</div>' +
        // the defense committee, from the defense file
        (st[0] === 6 && (App.db.committee || []).some(function (c) { return c.student_id === s.id && c.kind === 'مناقشة'; }) ? '<p class="muted" style="font-size:13.5px;margin:6px 0 0">لجنة المناقشة: ' +
          (App.db.committee || []).filter(function (c) { return c.student_id === s.id && c.kind === 'مناقشة'; }).sort(function (a, b) { return a.ord - b.ord; })
            .map(function (c) { return UI.esc(Def.exName(Def.examiner(c.examiner_id))) + ' (' + UI.esc(c.role) + ')'; }).join('، ') + '</p>' : '') +
        (blocked ? '<p class="muted" style="margin:4px 0;font-size:13.5px">' + UI.esc(why) + '</p>' : '') +
        (st[0] === 6 && !closed && !done(st) ? '<p class="muted" style="margin:4px 0;font-size:13.5px">' + UI.esc(defenseFileBlocked(s, R) || 'يُكمل في ملف المناقشة: المحضر، واللجنتان، وتأكيد القسم، والموعد، والأمر الإداري.') + '</p>' : '') +
        (st[2].some(function (k) { return R[k]; }) ? '<div class="kv" style="margin-top:6px">' + st[2].filter(function (k) { return R[k]; }).map(function (k) {
          return '<div><span>' + TR(k) + '</span>' + val(k, R[k]) + '</div>'; }).join('') + '</div>' : '') +
        (st[0] === 6 && R.defense_date && t.currentEnd && R.defense_date > t.currentEnd ? '<p class="err" style="margin:4px 0">موعد المناقشة بعد انتهاء المدة — يحتاج تمديداً</p>' : '') +
        '</div></li>'; }).join('') + '</ol></section>' +

    // Grades after the defense: the courses average and the defense grade give the final grade by the unit's formula.
    (R.defense_date && R.defense_date <= today ? '<section class="panel sec grades"><div class="panel-h"><h2>الدرجات والمعدل النهائي</h2>' +
      '<button class="btn sm" id="b-grades">' + Icon(R.courses_avg || R.defense_grade ? 'edit' : 'plus', 16) + (R.courses_avg || R.defense_grade ? 'تعديل الدرجات' : 'إدخال الدرجات') + '</button></div>' +
      '<div class="info">' + box('معدل الكورسات', R.courses_avg ? '<span class="num">' + UI.esc(R.courses_avg) + '</span>' : '<span class="muted">—</span>') +
      box(phd ? 'درجة مناقشة الأطروحة' : 'درجة مناقشة الرسالة', R.defense_grade ? '<span class="num">' + UI.esc(R.defense_grade) + '</span>' : '<span class="muted">—</span>') +
      box('المعدل النهائي', R.final_grade ? '<span class="num final">' + UI.esc(R.final_grade) + '</span>' : '<span class="muted">يُحسب بعد إدخال الدرجتين</span>') + '</div>' +
      '<p class="formula">' + formulaText(R.courses_avg, R.defense_grade) + '</p></section>' : '') +

    '<div class="grid2 sec">' +
    '<section class="panel"><div class="panel-h"><h2>التمديدات</h2>' + (grad ? '' : '<button class="btn sm" id="b-ext">' + Icon('plus', 16) + 'تمديد</button>') + '</div>' +
    (d.extensions.length ? '<div class="info c2">' + d.extensions.map(function (x) {
      return '<div class="info-h">التمديد ' + ordM(x.seq) + '</div>' + box('المدة', UI.months(x.months) + (x.minister_exception === 'نعم' ? ' <span class="pill bad">استثناء وزاري</span>' : '')) +
        box('رقم الأمر', x.order_no ? '<span class="num">' + UI.esc(x.order_no) + '</span>' : '<span class="muted">—</span>') +
        box('من', '<span class="num">' + UI.fmt(x.from_date) + '</span>') + box('إلى', '<span class="num">' + UI.fmt(x.to_date) + '</span>'); }).join('') + '</div>'
      : '<p class="empty">' + (grad ? 'لا تمديدات.' : 'لا تمديدات. التمديد 3 أو 6 أو 12 شهراً ويبدأ من نهاية المدة الحالية.') + '</p>') +
    (grad ? '<p class="muted small" style="margin:10px 0 0">الطالب خريج، فلا تمديد ولا تغيير حالة بعد التخرج.</p>' : '') + '</section>' +
    '<section class="panel"><h2>تغييرات الحالة</h2>' + (d.events.length ? '<div class="info c2">' + d.events.map(function (e) {
      return '<div class="info-h">' + UI.esc(e.new_status) + '</div>' + box('التاريخ', '<span class="num">' + UI.fmt(e.order_date || String(e.entered_at).slice(0, 10)) + '</span>') +
        box('رقم الأمر', e.order_no ? '<span class="num">' + UI.esc(e.order_no) + '</span>' : '<span class="muted">—</span>') +
        (e.postpone_type ? box('نوع التأجيل', UI.esc(e.postpone_type)) + box('مدة التأجيل', +e.postpone_months ? UI.months(e.postpone_months) : '<span class="muted">—</span>') : '') +
        (e.reason ? box('السبب', UI.esc(e.reason), true) : ''); }).join('') + '</div>'
      : '<p class="empty">لم يُسجَّل تأجيل أو انسحاب أو نقل أو ترقين أو عودة بالاستمرارية.</p>') + '</section></div>' +

    '<section class="panel sec"><h2>الكتب الصادرة</h2>' + (d.letters.length ? '<div class="info">' + d.letters.slice().reverse().map(function (l) {
      return '<div class="it"><span class="num">' + UI.fmt(l.issued_at) + '</span><div>' + UI.esc(l.letter_type) + '</div>' +
        (l.recipient ? '<small class="to">إلى: ' + UI.esc(l.recipient) + '</small>' : '') + '</div>'; }).join('') + '</div>'
      : '<p class="empty">لم يصدر له كتاب بعد.</p>') + '</section></div>';

  // «(معدل الكورسات × 24 + درجة الرسالة × 12) ÷ 36», with the numbers once they are in.
  function formulaText(c, g) {
    var rule = gradeRule(s), fin = finalGrade(s, c, g), thesis = phd ? 'درجة الأطروحة' : 'درجة الرسالة';
    var head = 'المعادلة' + (phd && s.dept === 'الرياضيات' ? ' (دكتوراه قسم الرياضيات)' : '') + ': ';
    if (!fin) return head + '(معدل الكورسات × ' + rule.courses + ' + ' + thesis + ' × ' + rule.thesis + ') ÷ ' + rule.total;
    return head + '<span class="num" dir="ltr">(' + parseGrade(c) + ' × ' + rule.courses + ' + ' + parseGrade(g) + ' × ' + rule.thesis + ') ÷ ' + rule.total + ' = ' + fin + '</span>';
  }
  function box(label, html, wide) { return '<div class="it' + (wide ? ' wide' : '') + '"><span>' + label + '</span><div>' + html + '</div></div>'; }
  function ordF(n) { return ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة'][n - 1] || n; }
  function ordM(n) { return ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس'][n - 1] || n; }
  // A result in its own colour: passed green, resit orange, failed red.
  function res(v) { return v ? '<span class="rv ' + (v === 'ناجح' ? 'ok' : v === 'مكمل' ? 'warn' : 'bad') + '">' + UI.esc(v) + '</span>' : '<span class="muted">—</span>'; }
  var reload = function (msg) { UI.toast(msg); App.rows = null; Views.student(el, id); };
  var field = function (k, sheet, v, type) {
    var title = App.title(sheet, k), L = App.boot.lists, opts = { gender: L.gender, dept: L.dept, degree: L.degree, channel: L.channel, thesis_lang: L.thesis_lang }[k];
    if (k === 'spec_exact' && L.spec_exact[s.dept]) opts = L.spec_exact[s.dept];
    if (opts) return '<label class="f">' + title + '<select name="' + k + '">' + UI.options(opts, v, '—') + '</select></label>';
    if (k === 'notes') return '<label class="f">' + title + '<textarea name="' + k + '" rows="2">' + UI.esc(v) + '</textarea></label>';
    return '<label class="f">' + title + '<input name="' + k + '" type="' + (type || (DATE_FIELDS.test(k) ? 'date' : 'text')) + '" value="' + UI.esc(v) + '"></label>';
  };

  document.getElementById('b-edit').onclick = function () {
    UI.modal('تعديل بيانات الطالب', '<div class="form">' + BASIC_FIELDS.map(function (k) { return field(k, 'students', s[k]); }).join('') + '</div>',
      [{ label: 'حفظ', cls: 'pri', onClick: async function (f) {
        var data = UI.formData(f), patch = {};
        BASIC_FIELDS.forEach(function (k) { if ((data[k] || '') !== (s[k] || '')) patch[k] = data[k]; });
        if (!Object.keys(patch).length) return;
        await Api.call('updateStudent', { id: s.id, patch: patch, baseUpdatedAt: s.updated_at }); reload('حُفظت البيانات');
      } }, { label: 'إلغاء' }]);
  };
  var bs = document.getElementById('b-status');
  if (bs) bs.onclick = function () {
    var f = UI.modal('تغيير حالة الطالب', '<label class="f">الحالة الجديدة<select name="new_status" id="ev-st">' + UI.options(statusOpts) + '</select></label>' +
      '<label class="f" id="ev-pt">نوع التأجيل<select name="postpone_type"><option value="كورس">كورس — يضيف 6 أشهر</option><option value="سنة">سنة — يضيف 12 شهراً</option></select></label>' +
      '<label class="f">السبب<input name="reason"></label><div class="form"><label class="f">رقم الأمر<input name="order_no"></label><label class="f">تاريخ الأمر<input name="order_date" type="date"></label></div>' +
      '<div class="form" id="ev-ext"><label class="f">مدة التمديد الإلزامي<select name="ext_months"><option value="6" selected>6 أشهر</option><option value="3">3 أشهر</option><option value="12">12 شهراً</option></select></label></div>' +
      '<p class="muted" id="ev-note" style="font-size:13.5px;margin:0"></p>',
      [{ label: 'حفظ', cls: 'pri', onClick: async function (f) {
        var data = UI.formData(f);
        if (data.new_status === 'عائد بالاستمرارية' && !data.order_no) throw new Error('العودة بالاستمرارية تحتاج رقم الأمر الجامعي');
        if (data.new_status !== 'مؤجل') delete data.postpone_type;
        if (data.new_status !== 'عائد بالاستمرارية') delete data.ext_months;
        data.student_id = s.id; await Api.call('addEvent', data); reload('سُجّلت الحالة: ' + data.new_status);
      } }, { label: 'إلغاء' }]);
    var notes = { 'مؤجل': 'يعود بعد التأجيل إلى المرحلة نفسها، ولا يُحسب التأجيل من حد استثناء الوزير.', 'عائد بالاستمرارية': 'يعيد الكورسات كمحاولة ثانية، ويُسجَّل له التمديد الإلزامي بالمدة المختارة مع العودة.',
      'عودة من التأجيل': 'يعود إلى: ' + (s.stage_before_postpone || 'مرحلة الكورسات'), 'مرقّن قيده': 'إنهاء العلاقة — بطلب الطالب أو بالرسوب في الدور الثاني.' };
    var sync = function () { var v = f.querySelector('#ev-st').value; f.querySelector('#ev-pt').style.display = v === 'مؤجل' ? '' : 'none';
      f.querySelector('#ev-ext').style.display = v === 'عائد بالاستمرارية' ? '' : 'none'; f.querySelector('#ev-note').textContent = notes[v] || ''; };
    f.querySelector('#ev-st').onchange = sync; sync();
  };
  // The decision after failing the second round.
  var dEnd = document.getElementById('d-end'), dBack = document.getElementById('d-back');
  var orderFields = '<div class="form"><label class="f">رقم الأمر الجامعي<input name="order_no"></label><label class="f">تاريخ الأمر<input name="order_date" type="date"></label></div>';
  if (dEnd) dEnd.onclick = function () {
    UI.modal('ترقين القيد وإنهاء العلاقة', orderFields + '<label class="f">ملاحظة (اختياري)<input name="note"></label>' +
      '<p class="muted" style="font-size:13.5px;margin:0">يبقى الطالب «مرقّن قيده» وتنتهي علاقته بالدراسة. يمكن إرجاعه لاحقاً بأمر عودة بالاستمرارية.</p>',
      [{ label: 'تأكيد الترقين', cls: 'danger', onClick: async function (f) {
        var x = UI.formData(f); if (!x.order_no) throw new Error('أدخل رقم الأمر الجامعي');
        await Api.call('addEvent', { student_id: s.id, new_status: 'مرقّن قيده', reason: 'إنهاء العلاقة' + (x.note ? ' — ' + x.note : ''), order_no: x.order_no, order_date: x.order_date });
        reload('سُجّل ترقين القيد وإنهاء العلاقة');
      } }, { label: 'إلغاء' }]);
  };
  if (dBack && examFail) dBack.onclick = function () {
    UI.modal('عودة بالاستمرارية على أول مباشرة — ' + (backLeft === 2 ? 'المرة الأولى' : 'المرة الثانية والأخيرة'), orderFields +
      '<p class="muted" style="font-size:13.5px;margin:0">بلا تمديد: تبقى نهاية مدته ' + UI.fmt(t.currentEnd) + ' كما هي من أول مباشرة. يعود إلى الامتحان الشامل بمحاولتين جديدتين.</p>',
      [{ label: 'تسجيل العودة', cls: 'pri', onClick: async function (f) {
        var x = UI.formData(f); if (!x.order_no) throw new Error('أدخل رقم الأمر الجامعي');
        await Api.call('addEvent', { student_id: s.id, new_status: 'عائد بالاستمرارية', reason: EXAM_FAIL_REASON, order_no: x.order_no, order_date: x.order_date });
        reload('سُجّلت العودة بالاستمرارية على أول مباشرة، ويعود إلى الامتحان الشامل');
      } }, { label: 'إلغاء' }]);
  };
  else if (dBack) dBack.onclick = function () {
    UI.modal('عائد بالاستمرارية مع تمديد إلزامي — ' + (backLeft === 2 ? 'المرة الأولى' : 'المرة الثانية والأخيرة'), orderFields +
      '<div class="form"><label class="f">مدة التمديد الإلزامي<select name="ext_months"><option value="6" selected>6 أشهر</option><option value="3">3 أشهر</option><option value="12">12 شهراً</option></select></label>' +
      '<label class="f">رقم أمر التمديد (إن اختلف)<input name="ext_order_no"></label></div>' +
      '<p class="muted" style="font-size:13.5px;margin:0">يعود إلى مرحلة الكورسات ويعيدها كمحاولة ثانية، ويُسجَّل التمديد معه فيتغيّر تاريخ انتهاء مدته.</p>',
      [{ label: 'تسجيل العودة والتمديد', cls: 'pri', onClick: async function (f) {
        var x = UI.formData(f); if (!x.order_no) throw new Error('أدخل رقم الأمر الجامعي');
        await Api.call('addEvent', { student_id: s.id, new_status: 'عائد بالاستمرارية', reason: 'رسوب في الدور الثاني', order_no: x.order_no, order_date: x.order_date,
          ext_months: Number(x.ext_months), ext_order_no: x.ext_order_no || x.order_no, ext_order_date: x.order_date });
        reload('سُجّلت العودة بالاستمرارية مع تمديد ' + UI.months(Number(x.ext_months)));
      } }, { label: 'إلغاء' }]);
  };
  var bg = document.getElementById('b-grades');
  if (bg) bg.onclick = function () {
    var gf = UI.modal('الدرجات والمعدل النهائي', '<div class="form">' +
      '<label class="f">معدل الكورسات<input name="courses_avg" inputmode="decimal" placeholder="مثل 82.5" value="' + UI.esc(R.courses_avg || '') + '"></label>' +
      '<label class="f">' + (phd ? 'درجة مناقشة الأطروحة' : 'درجة مناقشة الرسالة') + '<input name="defense_grade" inputmode="decimal" placeholder="مثل 88" value="' + UI.esc(R.defense_grade || '') + '"></label></div>' +
      '<p class="formula" id="g-prev"></p><p class="muted" style="font-size:13.5px;margin:6px 0 0">بعد حفظ الدرجتين يُحسب المعدل النهائي ويصبح الطالب «خريج»، فلا يُسمح بعدها بالتمديد ولا بتغيير الحالة.</p>',
      [{ label: 'حفظ', cls: 'pri', onClick: async function (f) {
        var x = UI.formData(f);
        await Api.call('saveResearch', { student_id: s.id, patch: { courses_avg: x.courses_avg, defense_grade: x.defense_grade }, baseUpdatedAt: R.updated_at });
        reload('حُفظت الدرجات' + (finalGrade(s, x.courses_avg, x.defense_grade) ? '، والمعدل النهائي ' + finalGrade(s, x.courses_avg, x.defense_grade) : ''));
      } }, { label: 'إلغاء' }]);
    var prev = function () { gf.querySelector('#g-prev').innerHTML = formulaText(gf.courses_avg.value, gf.defense_grade.value); };
    gf.addEventListener('input', prev); prev(); gf.courses_avg.focus();
  };
  var bc = document.getElementById('b-course');
  if (bc) bc.onclick = function () {
    var att = nextCourseAttempt(s, d.courses), old = d.courses.filter(function (c) { return Number(c.attempt) === att; })[0] || {};
    var sel = function (n, v, lbl) { return '<label class="f">' + lbl + '<select name="' + n + '">' + UI.options(n === 'round2' ? ['ناجح', 'راسب'] : ['ناجح', 'مكمل'], v, '—') + '</select></label>'; };
    var cf = UI.modal('نتيجة الكورسات — المحاولة ' + att, '<div class="form">' + sel('course1', old.course1, 'الكورس الأول') + sel('course2', old.course2, 'الكورس الثاني') + sel('round2', old.round2, 'الدور الثاني (للمكملين)') + '</div>' +
      '<p class="muted" style="font-size:13.5px;margin:0">تُدخل نتيجتا الكورسين معاً في نهاية الكورس الثاني. الدور الثاني لمن كان مكملاً، والراسب فيه يُرقَّن قيده ويُطلب قرار: ترقين أو عودة بالاستمرارية.</p>',
      [{ label: 'حفظ', cls: 'pri', onClick: async function (f) {
        var x = UI.formData(f); if (!x.course1 || !x.course2) throw new Error('اختر نتيجتي الكورسين معاً');
        await Api.call('saveCourses', { items: [{ student_id: s.id, attempt: att, course1: x.course1, course2: x.course2, round2: x.round2 }] });
        reload(x.round2 === 'راسب' ? 'رسب في الدور الثاني: اختر ترقين القيد أو العودة بالاستمرارية' : 'حُفظت النتيجة');
      } }, { label: 'إلغاء' }]);
    var r2 = cf.round2, lock = function () {
      r2.disabled = !(cf.course1.value && cf.course2.value && (cf.course1.value === 'مكمل' || cf.course2.value === 'مكمل'));
      if (r2.disabled) r2.value = '';
      cf.querySelector('[data-err]').textContent = '';
    };
    cf.addEventListener('change', lock); lock();
  };
  var examDialog = function (edit) {
    var cur = edit ? lastExam : {};
    UI.modal(edit ? 'تعديل المحاولة ' + ordF(lastExam.attempt) + ' في الامتحان الشامل' : 'الامتحان الشامل — المحاولة ' + (examLeft === 2 ? 'الأولى' : 'الثانية'),
      '<div class="form"><label class="f">تاريخ الامتحان<input name="exam_date" type="date" value="' + UI.esc(cur.exam_date || '') + '"></label><label class="f">النتيجة<select name="result">' + UI.options(['ناجح', 'راسب'], cur.result) + '</select></label></div>' +
      (!edit && examLeft === 1 ? '<p class="muted" style="font-size:13.5px;margin:0">هذه المحاولة الأخيرة: الرسوب فيها يرقّن القيد ويوجب العودة بالاستمرارية على أول مباشرة.</p>' : ''),
      [{ label: 'حفظ', cls: 'pri', onClick: async function (f) {
        var x = UI.formData(f); if (!x.exam_date) throw new Error('أدخل تاريخ الامتحان');
        x.student_id = s.id; if (edit) x.attempt = lastExam.attempt;
        var after = await Api.call('saveExam', x);
        reload(x.result === 'ناجح' ? 'اجتاز الامتحان الشامل — فُتحت خطوات البحث' : (after && after.status === 'مرقّن قيده') ? 'رسب في المحاولتين: سجّل العودة بالاستمرارية على أول مباشرة' : 'سُجّل الرسوب، وبقيت له محاولة واحدة');
      } }, { label: 'إلغاء' }]);
  };
  var be = document.getElementById('b-exam'), bee = document.getElementById('b-exam-edit');
  if (be) be.onclick = function () { examDialog(false); };
  if (bee) bee.onclick = function () { examDialog(true); };
  el.querySelectorAll('[data-step]').forEach(function (b) {
    b.onclick = function () {
      var st = STEPS.filter(function (x) { return x[0] === +b.dataset.step; })[0];
      UI.modal('الخطوة: ' + st[1], '<div class="form">' + st[2].map(function (k) { return field(k, 'research', R[k], k === 'sci_grade' ? 'text' : undefined); }).join('') + '</div>' +
        '',
        [{ label: 'حفظ', cls: 'pri', onClick: async function (f) {
          var x = UI.formData(f), patch = {};
          st[2].forEach(function (k) { if ((x[k] || '') !== (R[k] || '')) patch[k] = x[k]; });
          if (!Object.keys(patch).length) return;
          await Api.call('saveResearch', { student_id: s.id, patch: patch, baseUpdatedAt: R.updated_at }); reload('حُفظت الخطوة');
        } }, { label: 'إلغاء' }]);
    };
  });
  var bx = document.getElementById('b-ext');
  if (bx) bx.onclick = function () {
    var f = UI.modal('تمديد مدة الطالب', '<label class="f">المدة<select name="months" id="x-m"><option value="3">3 أشهر</option><option value="6">6 أشهر</option><option value="12">سنة (12 شهراً)</option></select></label>' +
      '<div class="form"><label class="f">رقم الأمر<input name="order_no"></label><label class="f">تاريخ الأمر<input name="order_date" type="date"></label></div><div id="x-prev" class="panel"></div>',
      [{ label: 'تسجيل التمديد', cls: 'pri', onClick: async function (f) {
        var x = UI.formData(f); x.student_id = s.id; await Api.call('addExtension', x); reload('سُجّل التمديد');
      } }, { label: 'إلغاء' }]);
    var sync = function () {
      var r = nextExtensionRange(s, d.extensions, d.events, +f.querySelector('#x-m').value, App.boot.settings);
      f.querySelector('#x-prev').innerHTML = 'من <b class="num">' + UI.fmt(r.from) + '</b> إلى <b class="num">' + UI.fmt(r.to) + '</b>' +
        (r.needsMinisterException ? '<p class="err" style="margin:6px 0 0">مجموع التمديد سيتجاوز سنة — يحتاج استثناء الوزير.</p>' : '');
    };
    f.querySelector('#x-m').onchange = sync; sync();
  };
};
