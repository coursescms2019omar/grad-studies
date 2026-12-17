// «المناقشات»: the defense files, the defense calendar and the examiners database.
// Every rule (committees, plagiarism ≠ defense, the department's tick, clashes, the order) is in core (records.js and
// actions.js) and is enforced by the server too; these screens show the same checks live, before saving.
var DefFilter = { q: '', stage: '', degree: '' }, DexFilter = { q: '', title: '' }, DcalState = { ym: '', sel: '' };

var Def = (function () {
  var GONE = { 'منسحب': 1, 'منقول': 1, 'مرقّن قيده': 1 };
  var TITLES = ['أستاذ', 'أستاذ مساعد', 'مدرس', 'مدرس مساعد'];
  var OUR = 'جامعة الموصل/كلية علوم الحاسوب والرياضيات';
  var NEXT = { dossier: 'استلام المحضر من مقررية العمادة', defense: 'أعضاء لجنة المناقشة', plag: 'أعضاء لجنة الاستلال', confirm: 'تأشير تأكيد القسم',
    date: 'تاريخ المناقشة وساعتها', order: 'رقم الأمر الإداري وتاريخه', issued: '—', held: '—' };
  var PILL = { dossier: 'dead', defense: 'warn', plag: 'warn', confirm: 'warn', date: 'warn', order: '', issued: 'ok', held: 'dead' };
  var STAGES = ['بانتظار المحضر', 'تسجيل لجنة المناقشة', 'تسجيل لجنة الاستلال', 'بانتظار تأكيد القسم', 'تحديد الموعد', 'إصدار الأمر الإداري', 'صدر الأمر', 'نوقش'];
  // the list shows what needs Iman's work first, then the orders issued, then files waiting for the dossier, then the held ones
  var ORDER = ['تسجيل لجنة المناقشة', 'تسجيل لجنة الاستلال', 'بانتظار تأكيد القسم', 'تحديد الموعد', 'إصدار الأمر الإداري', 'صدر الأمر', 'بانتظار المحضر', 'نوقش'];
  var WORK = { defense: 1, plag: 1, confirm: 1, date: 1, order: 1 };
  var ORDER_FILE = { 'دبلوم عالي': 'diploma', 'ماجستير': 'master', 'دكتوراه': 'phd' };
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  function student(id) { return App.db.students.filter(function (s) { return s.id === id; })[0]; }
  function research(id) { return App.db.research.filter(function (r) { return r.student_id === id; })[0] || {}; }
  function committee(id, kind) {
    return (App.db.committee || []).filter(function (c) { return c.student_id === id && (!kind || c.kind === kind); }).sort(function (a, b) { return a.ord - b.ord; });
  }
  function examiner(id) { return (App.db.examiners || []).filter(function (e) { return e.id === id; })[0]; }
  function exName(e) { if (!e) return '؟'; return (e.degree === 'دكتوراه' && !/^\s*(أ\.?\s*)?د\./.test(e.name) ? 'د. ' : '') + e.name; }
  function byName(name) { var k = examinerKey(name); return k ? (App.db.examiners || []).filter(function (e) { return examinerKey(e.name) === k; })[0] : null; }
  function closed(s) {
    var c = App.db.courses.filter(function (x) { return x.student_id === s.id; }), e = App.db.exams.filter(function (x) { return x.student_id === s.id; });
    return researchClosedReason(s, c, e);
  }
  function stage(s) { return defenseStage(s, research(s.id), committee(s.id), App.today()); }
  function dayName(iso) { return iso ? DAYS[new Date(iso + 'T12:00:00Z').getUTCDay()] : ''; }
  function shortName(n) { return String(n || '').split(' ').slice(0, 2).join(' '); }
  // Files Iman works on: the research is open and the scientific evaluation is in, or anything of the defense is recorded.
  function files() {
    return App.db.students.filter(function (s) {
      if (GONE[s.status] || closed(s)) return false;
      var r = research(s.id);
      return !!(r.sci_delivery_date || r.sci_grade || r.dossier_date || r.defense_date || r.defense_order || committee(s.id).length);
    });
  }
  // Defenses on one day (students still studying), and what clashes among them.
  function onDay(iso) {
    return App.db.research.filter(function (r) { return r.defense_date === iso; }).map(function (r) { return student(r.student_id); })
      .filter(function (s) { return s && !GONE[s.status]; }).sort(function (a, b) { return String(research(a.id).defense_time).localeCompare(String(research(b.id).defense_time)); });
  }
  function dayClashes(list) {
    var out = [], big = { 'ماجستير': 1, 'دكتوراه': 1 };
    for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) {
      var a = list[i], b = list[j];
      if (big[a.degree] && big[b.degree]) out.push('مناقشتا ' + a.degree + ' و' + b.degree + ' في يوم واحد: ' + shortName(a.name) + ' و' + shortName(b.name));
      var ids = committee(b.id, 'مناقشة').map(function (c) { return c.examiner_id; });
      committee(a.id, 'مناقشة').forEach(function (c) { if (ids.indexOf(c.examiner_id) >= 0) out.push('«' + exName(examiner(c.examiner_id)) + '» في لجنتي ' + shortName(a.name) + ' و' + shortName(b.name)); });
    }
    return out;
  }
  function addDays(iso, n) { var d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  // The nearest working days (Sunday to Thursday) after this date with no clash for this committee.
  function freeDays(sid, from, ids, n) {
    var out = [];
    for (var i = 1; i <= 45 && out.length < n; i++) {
      var d = addDays(from, i), wd = new Date(d + 'T12:00:00Z').getUTCDay();
      if (wd === 5 || wd === 6) continue;
      if (!defenseClashes(App.db, sid, d, ids).length) out.push(d);
    }
    return out;
  }
  function upcoming(exId) {
    var today = App.today();
    return (App.db.committee || []).filter(function (c) { return c.examiner_id === exId && c.kind === 'مناقشة'; })
      .map(function (c) { var s = student(c.student_id); return s && !GONE[s.status] ? research(s.id).defense_date : ''; })
      .filter(function (d) { return d && d >= today; }).sort();
  }
  // The administrative order, filled in this browser from the unit's three forms (orders/*.docx). A draft has no number.
  async function orderWord(s) {
    var r = research(s.id), f = ORDER_FILE[s.degree], buf;
    if (window.DEMO_ORDERS) buf = Uint8Array.from(atob(DEMO_ORDERS[f]), function (c) { return c.charCodeAt(0); }).buffer;
    else {
      var res = await fetch('orders/' + f + '.docx');
      if (!res.ok) throw new Error('لم يُعثر على نموذج الأمر الإداري (orders/' + f + '.docx)');
      buf = await res.arrayBuffer();
    }
    var data = buildOrderData(s, r, committee(s.id), App.db.examiners, { writer: App.Local.writerName(App.db), dean: App.Local.deanName(App.db), today: App.today() });
    var doc = new docxtemplater(new PizZip(buf), { delimiters: { start: '«', end: '»' }, paragraphLoop: true, linebreaks: true, nullGetter: function () { return ''; } });
    doc.render(data);
    var blob = doc.getZip().generate({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    await UI.saveFile((r.defense_order ? 'أمر إداري' : 'مسودة أمر إداري') + ' - ' + s.name + '.docx', blob);
  }
  function stagePill(st) { return '<span class="pill ' + PILL[st.key] + '">' + st.label + '</span>'; }
  return { GONE: GONE, TITLES: TITLES, OUR: OUR, NEXT: NEXT, STAGES: STAGES, ORDER: ORDER, WORK: WORK, DAYS: DAYS, student: student, research: research, committee: committee, examiner: examiner,
    exName: exName, byName: byName, closed: closed, stage: stage, stagePill: stagePill, files: files, onDay: onDay, dayClashes: dayClashes, dayName: dayName,
    shortName: shortName, freeDays: freeDays, upcoming: upcoming, orderWord: orderWord, addDays: addDays };
})();

// ---------- Examiner dialog (add or edit); after(e) runs once it is saved ----------
function examinerDialog(e, after) {
  var x = e || { degree: 'دكتوراه', workplace: Def.OUR };
  var places = [];
  (App.db.examiners || []).forEach(function (y) { if (y.workplace && places.indexOf(y.workplace) < 0) places.push(y.workplace); });
  if (places.indexOf(Def.OUR) < 0) places.unshift(Def.OUR);
  var form = UI.modal(e ? 'تعديل بيانات الأستاذ' : 'أستاذ جديد',
    '<div class="form"><label class="f" style="grid-column:1/-1">الاسم الثلاثي (بلا «د.»)<input name="name" value="' + UI.esc(x.name || '') + '" autocomplete="off"></label>' +
    '<label class="f">الشهادة<select name="degree">' + UI.options(['دكتوراه', 'ماجستير'], x.degree) + '</select></label>' +
    '<label class="f">اللقب العلمي<select name="title">' + UI.options(Def.TITLES, x.title, 'اختر') + '</select></label>' +
    '<label class="f" style="grid-column:1/-1">التخصص الدقيق<input name="specialty" value="' + UI.esc(x.specialty || '') + '"></label>' +
    '<label class="f" style="grid-column:1/-1">مكان العمل<input name="workplace" list="df-places" value="' + UI.esc(x.workplace || '') + '"></label>' +
    '<datalist id="df-places">' + places.map(function (p) { return '<option value="' + UI.esc(p) + '">'; }).join('') + '</datalist></div>' +
    (e && e.verified_at ? '<p class="muted small" style="margin:0">أكّد القسم معلوماته في ' + UI.fmt(e.verified_at) + '. تغيير الاسم أو اللقب أو التخصص أو مكان العمل يحتاج تأكيداً جديداً.</p>' : ''),
    [{ label: 'حفظ', cls: 'pri', onClick: async function (f) {
      var v = UI.formData(f); if (e) v.id = e.id;
      var saved = await Api.call('saveExaminer', v);
      UI.toast(e ? 'حُفظت بيانات الأستاذ' : 'أُضيف الأستاذ إلى القاعدة');
      if (after) { after(saved); return false; }
      App.render();
    } }].concat(e ? [{ label: 'حذف', cls: 'danger', onClick: async function () {
      await Api.call('deleteExaminer', { id: e.id }); UI.toast('حُذف الأستاذ من القاعدة'); App.render();
    } }] : []).concat([{ label: 'إلغاء', onClick: after ? function () { after(null); return false; } : null }]));
  return form;
}

// ---------- Committee dialog: the defense committee (with roles) or the plagiarism committee ----------
function committeeDialog(s, kind, state) {
  var r = Def.research(s.id), defense = kind === 'مناقشة';
  var rows = state || Def.committee(s.id, kind).map(function (c) { var e = Def.examiner(c.examiner_id); return { name: e ? e.name : '', role: c.role }; });
  if (!rows.length) {
    if (defense) {
      var n = USUAL_DEFENSE_MEMBERS[s.degree] || 3, sups = [r.supervisor, r.supervisor2].filter(Boolean);
      for (var i = 0; i < n; i++) rows.push({ name: '', role: i === 0 ? 'رئيساً' : 'عضواً' });
      (sups.length ? sups : ['']).forEach(function (sup) { var e = sup && Def.byName(sup); rows.push({ name: e ? e.name : '', role: 'عضواً ومشرفاً' }); });
    } else rows = [{ name: '' }, { name: '' }];
  }
  var other = Def.committee(s.id, defense ? 'استلال' : 'مناقشة').map(function (c) { return c.examiner_id; });
  var rowHtml = function (x, i) {
    return '<div class="df-mrow"><span class="num df-mi">' + (i + 1) + '</span><input name="m' + i + '" list="df-ex" value="' + UI.esc(x.name || '') + '" placeholder="اكتب اسم الأستاذ" aria-label="العضو ' + (i + 1) + '" autocomplete="off">' +
      (defense ? '<select name="r' + i + '" aria-label="صفة العضو ' + (i + 1) + '">' + UI.options(DEFENSE_ROLES, x.role) + '</select>' : '') +
      '<button type="button" class="btn sm ghost df-del" data-i="' + i + '" aria-label="حذف العضو ' + (i + 1) + '">' + Icon('close', 16) + '</button></div>';
  };
  var form = UI.modal((defense ? 'لجنة المناقشة' : 'لجنة الاستلال') + ' — ' + s.name,
    '<datalist id="df-ex">' + (App.db.examiners || []).map(function (e) { return '<option value="' + UI.esc(e.name) + '">' + UI.esc(e.title + ' · ' + e.specialty) + '</option>'; }).join('') + '</datalist>' +
    '<div class="df-mrows" id="df-rows">' + rows.map(rowHtml).join('') + '</div>' +
    '<div class="row" style="gap:8px"><button type="button" class="btn sm" id="df-addrow">' + Icon('plus', 16) + 'عضو آخر</button><button type="button" class="btn sm" id="df-newex">' + Icon('user', 16) + 'أستاذ جديد في القاعدة</button></div>' +
    (defense ? '' : '<p class="muted small" style="margin:0">لا يجوز أن يكون عضو لجنة الاستلال من أعضاء لجنة المناقشة.</p>') +
    '<div id="df-check" aria-live="polite"></div>',
    [{ label: 'حفظ', cls: 'pri', onClick: function () { return save(false); } }, { label: 'حفظ رغم التعارض', cls: 'danger', onClick: function () { return save(true); } }, { label: 'إلغاء' }]);
  var read = function () {
    return [].slice.call(form.querySelectorAll('.df-mrow')).map(function (row, i) {
      return { name: row.querySelector('input').value.trim(), role: defense ? row.querySelector('select').value : '' };
    });
  };
  var members = function (list) {
    var bad = [];
    var m = list.filter(function (x) { return x.name; }).map(function (x) { var e = Def.byName(x.name); if (!e) bad.push(x.name); return { examiner_id: e ? e.id : '', role: x.role }; });
    return { members: m, unknown: bad };
  };
  var force = form.querySelector('button.danger'), main = form.querySelector('button.pri');
  var check = function () {
    var m = members(read()), html = '', clashes = [];
    if (m.unknown.length) html += '<div class="df-alert">غير موجود في قاعدة الأساتذة: ' + m.unknown.map(UI.esc).join('، ') + ' — أضفه بزر «أستاذ جديد في القاعدة».</div>';
    var chk = committeeCheck(s, m.members.filter(function (x) { return x.examiner_id; }), other, kind, App.db);
    if (chk.errors.length) html += '<div class="df-alert">' + chk.errors.map(UI.esc).join('<br>') + '</div>';
    if (chk.note) html += '<div class="df-note">' + UI.esc(chk.note) + '</div>';
    if (defense && r.defense_date && !m.unknown.length) {
      clashes = defenseClashes(App.db, s.id, r.defense_date, m.members.map(function (x) { return x.examiner_id; })).filter(function (c) { return c.kind === 'person'; });
      if (clashes.length) html += '<div class="df-alert" role="alert"><b>تعارض في ' + Def.dayName(r.defense_date) + ' ' + UI.fmt(r.defense_date) + '</b><ul>' + clashes.map(function (c) { return '<li>' + UI.esc(c.text) + '</li>'; }).join('') + '</ul></div>';
    }
    if (defense && r.confirmed_at) html += '<p class="muted small" style="margin:0">أكّد القسم هذه اللجنة؛ تغيير أعضائها أو صفاتهم يُسقط التأكيد ويحتاج تأكيداً جديداً.</p>';
    form.querySelector('#df-check').innerHTML = html;
    force.hidden = !clashes.length;
  };
  var save = async function (allow) {
    var m = members(read());
    if (m.unknown.length) throw new Error('أضف أولاً إلى قاعدة الأساتذة: ' + m.unknown.join('، '));
    await Api.call('saveCommittee', { student_id: s.id, kind: kind, members: m.members, allowClash: allow });
    UI.toast(defense ? 'حُفظت لجنة المناقشة' : 'حُفظت لجنة الاستلال'); App.render();
  };
  var box = form.querySelector('#df-rows');
  box.addEventListener('input', check); box.addEventListener('change', check);
  box.addEventListener('click', function (e) {
    var b = e.target.closest('.df-del'); if (!b) return;
    var list = read(); list.splice(+b.dataset.i, 1); box.innerHTML = list.map(rowHtml).join(''); check();
  });
  form.querySelector('#df-addrow').onclick = function () { var list = read(); list.push({ name: '', role: 'عضواً' }); box.innerHTML = list.map(rowHtml).join(''); check(); box.querySelector('.df-mrow:last-child input').focus(); };
  form.querySelector('#df-newex').onclick = function () {
    var list = read();
    examinerDialog(null, function (e) {
      if (e) { var empty = list.filter(function (x) { return !x.name; })[0]; if (empty) empty.name = e.name; else list.push({ name: e.name, role: 'عضواً' }); }
      committeeDialog(s, kind, list);
    });
  };
  check();
}

// ---------- Defense file of one student ----------
Views.dfile = async function (el, id) {
  var s = Def.student(id);
  if (!s) { el.innerHTML = '<div class="panel"><p class="err">لم يُعثر على الطالب</p></div>'; return; }
  var r = Def.research(id), closed = Def.closed(s), grad = s.status === 'خريج', st = Def.stage(s), today = App.today();
  var defense = Def.committee(id, 'مناقشة'), plag = Def.committee(id, 'استلال'), lock = !!closed || grad;
  var complete = !committeeCheck(s, defense, [], 'مناقشة').errors.length;
  var btn = function (idA, label, cls) { return lock ? '' : '<button class="btn sm ' + (cls || '') + '" id="' + idA + '">' + label + '</button>'; };
  var step = function (n, key, title, body, actions) {
    var done = st.done > n - 1 || st.key === 'issued' || st.key === 'held', next = st.done === n - 1 && !lock;
    return '<li class="' + (done ? 'done' : next ? 'next' : '') + '"><span class="dot">' + (done ? '✓' : n) + '</span><div><div class="df-sh"><b>' + title + '</b><span class="row" style="gap:8px">' + (actions || '') + '</span></div>' + body + '</div></li>';
  };
  var val = function (v) { return '<span class="num">' + UI.esc(v) + '</span>'; };
  var date = function (v) { return v ? val(UI.fmt(v)) : '—'; };
  var trs = defense.map(function (c, i) {
    var e = Def.examiner(c.examiner_id) || {};
    return '<tr><td class="num">' + (i + 1) + '</td><td>' + UI.esc(Def.exName(e)) + '</td><td>' + UI.esc(e.title || '') + '</td><td>' + UI.esc(e.specialty || '') + '</td><td>' + UI.esc(e.workplace || '') + '</td><td class="df-role">' + UI.esc(c.role) + '</td></tr>';
  }).join('');
  var orderReady = st.key === 'order';
  el.innerHTML = '<div class="stu">' +
    '<section class="panel df-top"><div><h1>' + UI.esc(s.name) + '</h1><div class="muted">' + UI.esc(s.degree) + ' · ' + UI.esc(s.dept) + ' · مقبول للعام ' + val(s.admit_year || '—') +
      ' · ' + (s.thesis_lang === 'إنجليزية' ? 'الرسالة بالإنجليزية' : 'الرسالة بالعربية') + '</div>' + (r.new_title || r.title ? '<div class="df-title">' + UI.esc(r.new_title || r.title) + '</div>' : '') + '</div>' +
      '<div class="row" style="gap:8px">' + (closed ? '' : Def.stagePill(st)) + '<a class="btn sm" href="#student-' + UI.esc(id) + '">صفحة الطالب</a></div></section>' +
    (closed ? '<div class="panel"><p class="muted" style="margin:0">' + closed + '؛ يُفتح ملف المناقشة بعدها.</p></div></div>' :
    (grad ? '<p class="df-note" style="display:block;margin-bottom:14px">الطالب خريج: ملف مناقشته للعرض فقط.</p>' : '') +
    '<section class="panel sec"><h2>خطوات ملف المناقشة</h2><ol class="steps">' +
      step(1, 'dossier', 'استلام المحضر من مقررية العمادة',
        (r.dossier_date ? '<p class="df-line">استُلم في ' + date(r.dossier_date) + (r.dept_letter_no ? ' · كتاب القسم باللجنة المرقم ' + val(r.dept_letter_no) + ' في ' + date(r.dept_letter_date) : '') + (r.plag_ratio ? ' · نسبة الاستلال ' + val(r.plag_ratio + '%') : '') + '</p>' : '') +
        '<p class="df-line muted">في المحضر: التقويم العلمي ' + (r.sci_evaluator ? UI.esc(r.sci_evaluator) + (r.sci_grade ? ' (' + UI.esc(r.sci_grade) + ')' : '') : '<i>لم يُسجَّل في خطوات البحث</i>') +
          ' · المقيّم اللغوي ' + (r.lang_evaluator ? UI.esc(r.lang_evaluator) : '<i>لم يُسجَّل</i>') + '</p>',
        btn('df-b1', r.dossier_date ? 'تعديل' : 'تسجيل الاستلام', r.dossier_date ? '' : 'pri')) +
      step(2, 'defense', 'لجنة المناقشة',
        defense.length ? '<div class="df-scroll" tabindex="0"><table class="df-ctable"><thead><tr><th>ت</th><th>الاسم</th><th>اللقب العلمي</th><th>التخصص الدقيق</th><th>مكان العمل</th><th>العضوية</th></tr></thead><tbody>' + trs + '</tbody></table></div>' : '',
        btn('df-b2', defense.length ? 'تعديل اللجنة' : 'تسجيل اللجنة', defense.length || st.key !== 'defense' ? '' : 'pri')) +
      step(3, 'plag', 'لجنة الاستلال',
        plag.length ? '<div class="df-chips">' + plag.map(function (c) { return '<span>' + UI.esc(Def.exName(Def.examiner(c.examiner_id))) + '</span>'; }).join('') + '</div>' : '',
        btn('df-b3', plag.length ? 'تعديل' : 'تسجيل اللجنة', plag.length || st.key !== 'plag' ? '' : 'pri')) +
      step(4, 'confirm', 'تأكيد القسم لمعلومات الأعضاء',
        '<label class="df-tick"><input type="checkbox" id="df-tick"' + (r.confirmed_at ? ' checked' : '') + (lock || (!complete && !r.confirmed_at) ? ' disabled' : '') + '> تم التأكد من القسم أن أسماء الأعضاء وألقابهم وتخصصاتهم وأماكن عملهم صحيحة وحديثة</label>' +
        (r.confirmed_at ? '<p class="df-line muted">تم التأكيد من قبل الموظف المسؤول في ' + date(r.confirmed_at) + '</p>' : complete ? '<p class="df-line muted">أرسل مسودة الأمر إلى القسم، وبعد تأكيده هاتفياً أشّر هنا.</p>' : '<p class="df-line muted">يُؤشَّر بعد تسجيل لجنة المناقشة كاملة.</p>'),
        complete && !r.defense_order ? '<button class="btn sm" id="df-draft">' + Icon('download', 16) + 'مسودة الأمر (Word)</button>' : '') +
      step(5, 'date', 'موعد المناقشة',
        (r.defense_date ? '<p class="df-line">' + Def.dayName(r.defense_date) + ' ' + date(r.defense_date) + (r.defense_time ? ' · الساعة ' + val(r.defense_time) : '') + ' · ' + UI.esc(r.defense_hall || DEFENSE_HALL) + '</p>' : '') +
        (r.clash_note ? '<div class="df-alert">تعارض مقبول: ' + UI.esc(r.clash_note) + '</div>' : ''),
        btn('df-b5', r.defense_date ? 'تعديل' : 'تحديد الموعد', r.defense_date || st.key !== 'date' ? '' : 'pri')) +
      step(6, 'order', 'الأمر الإداري',
        r.defense_order ? '<p class="df-line">صدر بالرقم ' + val(r.defense_order) + ' في ' + date(r.defense_order_date) + (r.defense_date && r.defense_date > today ? ' · المناقشة بعد ' + val(UI.days(today, r.defense_date)) + ' يوماً' : '') + '</p>'
          : '<p class="df-line muted">' + (orderReady ? 'كل الخطوات مكتملة: أدخل رقم الأمر وتاريخه، ويخرج بصيغة Word من نموذج ' + UI.esc(s.degree) + '.' : 'يصدر بعد اكتمال الخطوات السابقة.') + '</p>',
        r.defense_order ? '<button class="btn sm" id="df-word">' + Icon('download', 16) + 'تنزيل الأمر (Word)</button>' + btn('df-b6', 'تعديل') : (lock ? '' : '<button class="btn sm' + (orderReady ? ' pri' : '') + '" id="df-b6"' + (orderReady ? '' : ' disabled') + '>إصدار الأمر الإداري</button>')) +
    '</ol></section></div>');
  if (closed) return;
  var on = function (sel, fn) { var b = el.querySelector(sel); if (b) b.onclick = fn; };
  on('#df-b1', function () {
    UI.modal('استلام المحضر — ' + s.name,
      '<div class="form"><label class="f">تاريخ استلام المحضر<input type="date" name="dossier_date" value="' + UI.esc(r.dossier_date || today) + '"></label>' +
      '<label class="f">نسبة الاستلال %<input name="plag_ratio" inputmode="decimal" value="' + UI.esc(r.plag_ratio || '') + '"></label>' +
      '<label class="f">رقم كتاب القسم باللجنة<input name="dept_letter_no" value="' + UI.esc(r.dept_letter_no || '') + '"></label>' +
      '<label class="f">تاريخ كتاب القسم<input type="date" name="dept_letter_date" value="' + UI.esc(r.dept_letter_date || '') + '"></label></div>' +
      '<p class="muted small" style="margin:0">رقم كتاب القسم وتاريخه يُكتبان في أول سطر من الأمر الإداري.</p>',
      [{ label: 'حفظ', cls: 'pri', onClick: async function (f) {
        var x = UI.formData(f); if (!x.dossier_date) throw new Error('أدخل تاريخ استلام المحضر');
        await Api.call('saveDefense', { student_id: id, patch: x }); UI.toast('سُجّل استلام المحضر'); App.render();
      } }, { label: 'إلغاء' }]);
  });
  on('#df-b2', function () { committeeDialog(s, 'مناقشة'); });
  on('#df-b3', function () { committeeDialog(s, 'استلال'); });
  var tick = el.querySelector('#df-tick');
  if (tick) tick.onchange = async function () {
    tick.disabled = true;
    try { await Api.call('saveDefense', { student_id: id, patch: { confirmed: tick.checked } }); UI.toast(tick.checked ? 'أُشّر تأكيد القسم' : 'أُلغي تأشير التأكيد'); App.render(); }
    catch (e) { tick.checked = !tick.checked; tick.disabled = false; UI.toast(e.message, true); }
  };
  var word = async function () { try { await Def.orderWord(Def.student(id)); } catch (e) { UI.toast(e.message, true); } };
  on('#df-draft', word); on('#df-word', word);
  on('#df-b5', function () {
    var ids = Def.committee(id, 'مناقشة').map(function (c) { return c.examiner_id; });
    var form = UI.modal('موعد المناقشة — ' + s.name,
      '<div class="form"><label class="f">تاريخ المناقشة<input type="date" name="defense_date" value="' + UI.esc(r.defense_date || '') + '"></label>' +
      '<label class="f">الساعة<input type="time" name="defense_time" value="' + UI.esc(r.defense_time || '09:00') + '"></label>' +
      '<label class="f" style="grid-column:1/-1">القاعة<input name="defense_hall" value="' + UI.esc(r.defense_hall || DEFENSE_HALL) + '"></label></div><div id="df-clash" aria-live="polite"></div>',
      [{ label: 'حفظ', cls: 'pri', onClick: function (f) { if (clashes.length) { f.querySelector('[name=defense_date]').focus(); return false; } return save(f, false); } },
        { label: 'حفظ رغم التعارض', cls: 'danger', onClick: function (f) { return save(f, true); } }, { label: 'إلغاء' }]);
    var clashes = [], main = form.querySelector('button.pri'), force = form.querySelector('button.danger');
    var check = function () {
      var d = form.querySelector('[name=defense_date]').value, box = form.querySelector('#df-clash');
      clashes = d ? defenseClashes(App.db, id, d, ids) : [];
      if (!clashes.length) { box.innerHTML = ''; main.textContent = 'حفظ'; force.hidden = true; return; }
      var free = Def.freeDays(id, d, ids, 2);
      box.innerHTML = '<div class="df-alert" role="alert"><div><b>تعارض في ' + Def.dayName(d) + ' ' + UI.fmt(d) + '</b><ul>' + clashes.map(function (c) { return '<li>' + UI.esc(c.text) + '</li>'; }).join('') + '</ul>' +
        (free.length ? '<div class="df-free">أقرب الأيام الخالية من التعارض: ' + free.map(function (x) { return Def.dayName(x) + ' ' + UI.fmt(x); }).join('، ') + '</div>' : '') + '</div></div>';
      main.textContent = 'اختيار يوم آخر'; force.hidden = false;
    };
    var save = async function (f, allow) {
      var x = UI.formData(f); if (!x.defense_date || !x.defense_time) throw new Error('أدخل تاريخ المناقشة وساعتها');
      await Api.call('saveDefense', { student_id: id, patch: x, allowClash: allow }); UI.toast(allow ? 'حُفظ الموعد رغم التعارض' : 'حُفظ موعد المناقشة'); App.render();
    };
    form.querySelector('[name=defense_date]').addEventListener('input', check); check();
  });
  on('#df-b6', function () {
    UI.modal('الأمر الإداري — ' + s.name,
      '<div class="form"><label class="f">رقم الأمر الإداري<input name="defense_order" value="' + UI.esc(r.defense_order || '') + '"></label>' +
      '<label class="f">تاريخ الأمر<input type="date" name="defense_order_date" value="' + UI.esc(r.defense_order_date || today) + '"></label></div>' +
      '<p class="muted small" style="margin:0">يُكتب الرقم والتاريخ في صفحة الطالب (خطوة الأمر الإداري والمناقشة)، ويُنزَّل الأمر بصيغة Word.' + (r.defense_order ? ' لإلغاء الأمر امسح رقمه واحفظ.' : '') + '</p>',
      [{ label: r.defense_order ? 'حفظ' : 'إصدار وتنزيل', cls: 'pri', onClick: async function (f) {
        // decided before saving: the instant save writes the number into this same record, so reading it afterwards finds it already there
        var issuing = !r.defense_order, x = UI.formData(f); if (x.defense_order && !x.defense_order_date) throw new Error('أدخل تاريخ الأمر');
        if (!x.defense_order) x.defense_order_date = '';
        await Api.call('saveDefense', { student_id: id, patch: x });
        UI.toast(x.defense_order ? 'صدر الأمر الإداري' : 'أُلغي رقم الأمر'); App.render();
        if (x.defense_order && issuing) await word();
      } }, { label: 'إلغاء' }]);
  });
};

// ---------- The list of files ----------
Views.dfiles = async function (el) {
  var F = DefFilter, L = App.boot.lists;
  el.innerHTML = '<div class="df-head"><h1>ملفات المناقشة</h1></div><section class="tbl"><div class="tbar">' +
    '<label class="search">' + Icon('search', 17) + '<input id="dfq" type="search" placeholder="بحث بالاسم" aria-label="بحث بالاسم" value="' + UI.esc(F.q) + '"></label>' +
    '<select id="dfs" aria-label="المرحلة">' + UI.options(Def.STAGES.concat(['الكل']), F.stage, 'الجارية (دون ما نوقش)') + '</select>' +
    '<select id="dfd" aria-label="الشهادة">' + UI.options(L.degree, F.degree, 'كل الشهادات') + '</select>' +
    '<span class="muted" id="dfc" style="margin-inline-start:auto"></span></div><div class="df-scroll" tabindex="0"><table><thead><tr><th>الطالب</th><th>الشهادة</th><th>القسم</th><th>المرحلة</th><th>موعد المناقشة</th><th>المطلوب الآن</th></tr></thead><tbody id="dfb"></tbody></table></div>' +
    '<p class="muted c-none" id="dfn" hidden>لا توجد ملفات بهذا البحث</p></section>' +
    '<p class="muted small" style="margin-top:10px">يظهر هنا الطالب بعد تسجيل التقويم العلمي في صفحته، أو عند البدء بملف مناقشته. ولأي طالب آخر في مرحلة البحث: زر «ملف المناقشة» في صفحته.</p>';
  var all = Def.files().map(function (s) { return { s: s, st: Def.stage(s), r: Def.research(s.id) }; })
    .sort(function (a, b) { return Def.ORDER.indexOf(a.st.label) - Def.ORDER.indexOf(b.st.label) || (a.st.key === 'held' ? -1 : 1) * String(a.r.defense_date || '9').localeCompare(String(b.r.defense_date || '9')); });
  var draw = function () {
    var list = all.filter(function (x) { return (F.stage === 'الكل' || (F.stage ? x.st.label === F.stage : x.st.key !== 'held')) && (!F.degree || x.s.degree === F.degree) && (!F.q || matchesSearch(x.s.name, F.q)); });
    document.getElementById('dfb').innerHTML = list.map(function (x) {
      return '<tr><td><a class="name" href="#dfile-' + UI.esc(x.s.id) + '">' + UI.esc(x.s.name) + '</a></td><td>' + UI.esc(x.s.degree) + '</td><td>' + UI.esc(x.s.dept) + '</td><td>' + Def.stagePill(x.st) + '</td>' +
        '<td class="num">' + (x.r.defense_date ? UI.fmt(x.r.defense_date) : '—') + (x.r.clash_note ? ' <span class="pill bad" title="' + UI.esc(x.r.clash_note) + '">تعارض</span>' : '') + '</td><td class="df-next">' + Def.NEXT[x.st.key] + '</td></tr>';
    }).join('');
    document.getElementById('dfc').innerHTML = 'عدد الملفات: <span class="num">' + list.length + '</span>';
    document.getElementById('dfn').hidden = !!list.length;
  };
  document.getElementById('dfq').oninput = function (e) { F.q = e.target.value; draw(); };
  document.getElementById('dfs').onchange = function (e) { F.stage = e.target.value; draw(); };
  document.getElementById('dfd').onchange = function (e) { F.degree = e.target.value; draw(); };
  draw();
};

// ---------- The defense calendar ----------
Views.dcal = async function (el) {
  var today = App.today(), S = DcalState;
  if (!S.ym) S.ym = today.slice(0, 7);
  var y = +S.ym.slice(0, 4), m = +S.ym.slice(5, 7), first = S.ym + '-01';
  var start = Def.addDays(first, -new Date(first + 'T12:00:00Z').getUTCDay());
  var last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), end = Def.addDays(last, 6 - new Date(last + 'T12:00:00Z').getUTCDay());
  var MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
  var cls = { 'ماجستير': '', 'دكتوراه': 'phd', 'دبلوم عالي': 'dip' };
  var days = [];
  for (var d = start; d <= end; d = Def.addDays(d, 1)) days.push(d);
  var monthDays = days.filter(function (x) { return x.slice(0, 7) === S.ym && Def.onDay(x).length; });
  if (!S.sel || S.sel.slice(0, 7) !== S.ym) S.sel = today.slice(0, 7) === S.ym ? (monthDays.filter(function (x) { return x >= today; })[0] || today) : (monthDays[0] || first);
  var chip = function (s) {
    var r = Def.research(s.id);
    // a click shows the day beside the calendar, with each committee and «فتح الملف»
    return '<span class="df-chip ' + cls[s.degree] + (r.defense_order ? '' : ' draft') + (r.defense_date < today ? ' held' : '') + '" title="' + UI.esc(s.name + ' · ' + s.degree + ' · ' + (r.defense_time || '')) + '">' +
      '<b>' + UI.esc(Def.shortName(s.name)) + '</b><small>' + (s.degree === 'دبلوم عالي' ? 'دبلوم' : s.degree) + (r.defense_time ? ' · <span class="num">' + UI.esc(r.defense_time.replace(/^0/, '')) + '</span>' : '') + '</small></span>';
  };
  var cell = function (d) {
    var list = Def.onDay(d), wd = new Date(d + 'T12:00:00Z').getUTCDay(), clash = d >= today && Def.dayClashes(list).length;
    var c = ['df-day'];
    if (wd === 5 || wd === 6) c.push('off'); if (d.slice(0, 7) !== S.ym) c.push('out'); if (d === today) c.push('is-today'); if (clash) c.push('clash'); if (d === S.sel) c.push('sel');
    return '<div class="' + c.join(' ') + '" data-d="' + d + '" tabindex="0" role="button" title="' + Def.dayName(d) + ' ' + UI.fmt(d) + '">' +
      '<div class="df-dn"><b class="num">' + (+d.slice(8)) + '</b>' + (clash ? '<span class="df-ctag">تعارض</span>' : '') + '</div>' + list.map(chip).join('') + '</div>';
  };
  var card = function (s) {
    var r = Def.research(s.id), st = Def.stage(s), c = Def.committee(s.id, 'مناقشة');
    return '<div class="df-card"><div class="t"><a href="#dfile-' + UI.esc(s.id) + '">' + UI.esc(s.name) + '</a>' + Def.stagePill(st) + '</div>' +
      '<div class="m">' + UI.esc(s.degree + ' · ' + s.dept) + (r.defense_time ? ' · الساعة <span class="num">' + UI.esc(r.defense_time.replace(/^0/, '')) + '</span>' : '') + ' · ' + UI.esc(r.defense_hall || DEFENSE_HALL) + '</div>' +
      (c.length ? '<ol>' + c.map(function (x) { return '<li>' + UI.esc(Def.exName(Def.examiner(x.examiner_id))) + ' <i>— ' + UI.esc(x.role) + '</i></li>'; }).join('') + '</ol>' : '<p class="muted small" style="margin:0">لم تُسجَّل اللجنة بعد</p>') +
      '<div style="margin-top:10px"><a class="btn sm" href="#dfile-' + UI.esc(s.id) + '">فتح الملف</a></div></div>';
  };
  var selList = Def.onDay(S.sel), selClash = S.sel >= today ? Def.dayClashes(selList) : [];
  var agenda = monthDays.map(function (d) { return '<div class="df-ag"><h3>' + Def.dayName(d) + ' ' + UI.fmt(d) + '</h3>' + Def.onDay(d).map(function (s) { return '<a href="#dfile-' + UI.esc(s.id) + '" class="df-aglink">' + chip(s) + '</a>'; }).join('') + '</div>'; }).join('');
  el.innerHTML = '<div class="df-head"><h1>رزنامة المناقشات</h1><div class="df-nav"><button class="btn sm" id="dc-prev">الشهر السابق</button><b>' + MONTHS[m - 1] + ' <span class="num">' + y + '</span></b>' +
    '<button class="btn sm" id="dc-next">الشهر التالي</button><button class="btn ghost sm" id="dc-today">اليوم</button></div></div>' +
    '<div class="df-wrap"><div><div class="df-cal"><div class="wk wh">' + Def.DAYS.map(function (x) { return '<div>' + x + '</div>'; }).join('') + '</div>' +
      (function () { var out = ''; for (var i = 0; i < days.length; i += 7) out += '<div class="wk">' + days.slice(i, i + 7).map(cell).join('') + '</div>'; return out; })() + '</div>' +
      '<div class="df-agenda">' + (agenda || '<p class="muted">لا مناقشات في هذا الشهر</p>') + '</div>' +
      '<div class="df-legend"><span><i style="background:var(--pri)"></i>ماجستير</span><span><i style="background:var(--teal-ink)"></i>دكتوراه</span><span><i style="background:var(--warn-fill)"></i>دبلوم عالٍ</span>' +
      '<span><i style="border:1px dashed var(--pri);background:#fff"></i>لم يصدر أمرها بعد</span><span><i style="background:var(--bad-soft);box-shadow:inset 0 0 0 2px var(--bad-fill)"></i>تعارض</span></div></div>' +
    '<aside class="df-side" aria-live="polite"><h2>' + Def.dayName(S.sel) + ' ' + UI.fmt(S.sel) + '</h2>' +
      (selClash.length ? '<div class="df-alert" role="alert">تعارض: ' + selClash.map(UI.esc).join('؛ ') + '</div>' : '') +
      (selList.length ? selList.map(card).join('') : '<p class="muted">لا مناقشات في هذا اليوم.</p>') + '</aside></div>';
  var go = function (delta) { var d = new Date(Date.UTC(y, m - 1 + delta, 1)); S.ym = d.toISOString().slice(0, 7); S.sel = ''; Views.dcal(el); };
  el.querySelector('#dc-prev').onclick = function () { go(-1); };
  el.querySelector('#dc-next').onclick = function () { go(1); };
  el.querySelector('#dc-today').onclick = function () { S.ym = today.slice(0, 7); S.sel = today; Views.dcal(el); };
  var pick = function (e) {
    var day = e.target.closest('.df-day'); if (!day) return;
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault(); S.sel = day.dataset.d; if (S.sel.slice(0, 7) !== S.ym) S.ym = S.sel.slice(0, 7); Views.dcal(el);
  };
  el.querySelector('.df-cal').addEventListener('click', pick); el.querySelector('.df-cal').addEventListener('keydown', pick);
};

// ---------- Examiners ----------
Views.dex = async function (el) {
  var F = DexFilter, today = App.today();
  el.innerHTML = '<div class="df-head"><h1>الأساتذة</h1><button class="btn pri" id="dx-add">' + Icon('plus', 17) + 'إضافة أستاذ</button></div><section class="tbl"><div class="tbar">' +
    '<label class="search">' + Icon('search', 17) + '<input id="dxq" type="search" placeholder="بحث بالاسم أو التخصص" aria-label="بحث بالاسم أو التخصص" value="' + UI.esc(F.q) + '"></label>' +
    '<select id="dxt" aria-label="اللقب العلمي">' + UI.options(Def.TITLES, F.title, 'كل الألقاب') + '</select><span class="muted" id="dxc" style="margin-inline-start:auto"></span></div>' +
    '<div class="df-scroll" tabindex="0"><table><thead><tr><th>الاسم</th><th>اللقب العلمي</th><th>التخصص الدقيق</th><th>مكان العمل</th><th>آخر تأكيد من القسم</th><th>المناقشات القادمة</th><th></th></tr></thead><tbody id="dxb"></tbody></table></div>' +
    '<p class="muted c-none" id="dxn" hidden>لا يوجد أستاذ بهذا البحث. أضفه بزر «إضافة أستاذ».</p></section>';
  var all = (App.db.examiners || []).slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
  var draw = function () {
    var list = all.filter(function (e) { return (!F.title || e.title === F.title) && (!F.q || matchesSearch(e.name + ' ' + e.specialty, F.q)); });
    document.getElementById('dxb').innerHTML = list.map(function (e) {
      var up = Def.upcoming(e.id);
      return '<tr><td><button type="button" class="linkbtn name" data-x="' + UI.esc(e.id) + '">' + UI.esc(Def.exName(e)) + '</button></td><td>' + UI.esc(e.title) + '</td><td>' + UI.esc(e.specialty) + '</td><td>' + UI.esc(e.workplace) + '</td>' +
        '<td>' + (e.verified_at ? '<span class="df-ok">✓ <span class="num">' + UI.fmt(e.verified_at) + '</span></span>' : '<span class="df-no">لم يؤكَّد بعد</span>') + '</td>' +
        '<td class="num">' + (up.length ? up.length + ' · ' + (up.length > 1 ? 'أقربها ' : '') + UI.fmt(up[0]) : '—') + '</td><td><button type="button" class="btn sm ghost" data-x="' + UI.esc(e.id) + '">' + Icon('edit', 15) + 'تعديل</button></td></tr>';
    }).join('');
    document.getElementById('dxc').innerHTML = 'عدد الأساتذة: <span class="num">' + list.length + '</span>';
    document.getElementById('dxn').hidden = !!list.length;
  };
  document.getElementById('dxq').oninput = function (e) { F.q = e.target.value; draw(); };
  document.getElementById('dxt').onchange = function (e) { F.title = e.target.value; draw(); };
  document.getElementById('dx-add').onclick = function () { examinerDialog(null); };
  document.getElementById('dxb').addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (b) examinerDialog(Def.examiner(b.dataset.x)); });
  draw();
};
