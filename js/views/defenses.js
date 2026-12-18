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
      // ready for its file (the research steps before it recorded), or a file already begun
      return !defenseFileBlocked(s, r) || !!(r.dossier_date || r.defense_date || r.defense_order || committee(s.id).length);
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

  function stagePill(st) { return '<span class="pill ' + PILL[st.key] + '">' + st.label + '</span>'; }
  return { GONE: GONE, TITLES: TITLES, OUR: OUR, NEXT: NEXT, STAGES: STAGES, ORDER: ORDER, WORK: WORK, DAYS: DAYS, student: student, research: research, committee: committee, examiner: examiner,
    exName: exName, byName: byName, closed: closed, stage: stage, stagePill: stagePill, files: files, onDay: onDay, dayClashes: dayClashes, dayName: dayName,
    shortName: shortName, freeDays: freeDays, upcoming: upcoming, addDays: addDays };
})();

// ---------- Examiner dialog (add or edit); after(e) runs once it is saved ----------
// A new examiner's number, chosen here so the instant save and the server's copy agree.
function newExId() { return 'EX-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
// ---------- Examiners from an Excel sheet ----------
var EX_COLS = [['name', 'الاسم'], ['degree', 'الشهادة'], ['title', 'اللقب العلمي'], ['specialty', 'التخصص الدقيق'], ['workplace', 'مكان العمل']];
function examinerTemplate() {
  var ws = XLSX.utils.aoa_to_sheet([EX_COLS.map(function (c) { return c[1]; }), ['سامر خليل إبراهيم', 'دكتوراه', 'أستاذ مساعد', 'ذكاء اصطناعي', Def.OUR]]);
  ws['!cols'] = [{ wch: 28 }, { wch: 10 }, { wch: 14 }, { wch: 24 }, { wch: 40 }];
  var wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, 'الأساتذة');
  XLSX.writeFile(wb, 'نموذج الأساتذة.xlsx');
}
// The header row is found by its words (الاسم، اللقب، التخصص، مكان العمل، الشهادة), in any order and any of the first rows.
function examinerRows(aoa) {
  var norm = function (v) { return normalizeArabic(String(v == null ? '' : v)).replace(/\s+/g, ' ').trim(); };
  var find = { name: /الاسم/, title: /اللقب/, specialty: /التخصص|الاختصاص/, workplace: /مكان العمل|الجهه|الجامعه|العمل/, degree: /الشهاده/ };
  for (var h = 0; h < Math.min(aoa.length, 10); h++) {
    var at = {}; aoa[h].forEach(function (cell, i) { var t = norm(cell); Object.keys(find).forEach(function (k) { if (at[k] == null && t && find[k].test(t)) at[k] = i; }); });
    if (at.name == null) continue;
    var titles = Def.TITLES.slice().sort(function (a, b) { return b.length - a.length; });
    return aoa.slice(h + 1).map(function (row) {
      var get = function (k) { return at[k] == null ? '' : String(row[at[k]] == null ? '' : row[at[k]]).trim(); };
      var t = norm(get('title')), title = titles.filter(function (x) { return norm(x) === t; })[0] || get('title');
      return { name: get('name'), degree: /ماجستير/.test(get('degree')) ? 'ماجستير' : 'دكتوراه', title: title, specialty: get('specialty'), workplace: get('workplace') || Def.OUR, new_id: newExId() };
    }).filter(function (r) { return r.name; });
  }
  throw new Error('لم يُعثر على عمود «الاسم» في الملف. نزّل النموذج واملأه.');
}
function examinerImport(file) {
  var go = async function () {
    var wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    var rows = examinerRows(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }));
    if (!rows.length) throw new Error('لا توجد أسماء في الملف');
    rows.forEach(function (r, i) { r.new_id += i; });
    // the same rules as the save, tried on a copy: what will be added and what will be skipped, before anything is saved
    var trial = App.Local.importExaminers(JSON.parse(JSON.stringify(App.db)), { rows: JSON.parse(JSON.stringify(rows)) }, App.ctx());
    var list = function (xs) { return '<ul class="df-skip">' + xs.map(function (x) { return '<li>' + UI.esc(x.name) + ' <span class="muted">— ' + UI.esc(x.reason) + '</span></li>'; }).join('') + '</ul>'; };
    UI.modal('استيراد الأساتذة من Excel',
      '<p style="margin:0">في الملف <b class="num">' + rows.length + '</b> اسماً: يُضاف منها <b class="num">' + trial.added + '</b>' +
      (trial.skipped.length ? '، ولا يُضاف <b class="num">' + trial.skipped.length + '</b>:' : '.') + '</p>' + (trial.skipped.length ? list(trial.skipped) : ''),
      trial.added ? [{ label: 'استيراد ' + trial.added + (trial.added > 10 ? ' أستاذاً' : ' أساتذة'), cls: 'pri', onClick: async function () {
        var out = await Api.call('importExaminers', { rows: rows });
        UI.toast('أُضيف ' + out.added + ' إلى قاعدة الأساتذة'); App.render();
      } }, { label: 'إلغاء' }] : [{ label: 'إغلاق' }]);
  };
  go().catch(function (e) { UI.toast(e.message, true); });
}
function examinerDialog(e, after) {
  var x = e || { degree: 'دكتوراه', workplace: Def.OUR };
  var places = [];
  (App.db.examiners || []).forEach(function (y) { if (y.workplace && places.indexOf(y.workplace) < 0) places.push(y.workplace); });
  if (places.indexOf(Def.OUR) < 0) places.unshift(Def.OUR);
  var form = UI.modal(e && e.id ? 'تعديل بيانات الأستاذ' : 'أستاذ جديد',
    '<div class="form"><label class="f" style="grid-column:1/-1">الاسم الثلاثي (بلا «د.»)<input name="name" value="' + UI.esc(x.name || '') + '" autocomplete="off"></label>' +
    '<label class="f">الشهادة<select name="degree">' + UI.options(['دكتوراه', 'ماجستير'], x.degree) + '</select></label>' +
    '<label class="f">اللقب العلمي<select name="title">' + UI.options(Def.TITLES, x.title, 'اختر') + '</select></label>' +
    '<label class="f" style="grid-column:1/-1">التخصص الدقيق<input name="specialty" value="' + UI.esc(x.specialty || '') + '"></label>' +
    '<label class="f" style="grid-column:1/-1">مكان العمل<input name="workplace" list="df-places" value="' + UI.esc(x.workplace || '') + '"></label>' +
    '<datalist id="df-places">' + places.map(function (p) { return '<option value="' + UI.esc(p) + '">'; }).join('') + '</datalist></div>' +
    (e && e.verified_at ? '<p class="muted small" style="margin:0">أكّد القسم معلوماته في ' + UI.fmt(e.verified_at) + '. تغيير الاسم أو اللقب أو التخصص أو مكان العمل يحتاج تأكيداً جديداً.</p>' : ''),
    [{ label: 'حفظ', cls: 'pri', onClick: async function (f) {
      var v = UI.formData(f); if (e && e.id) v.id = e.id; else v.new_id = newExId();
      var saved = await Api.call('saveExaminer', v);   // instant: the list shows it at once, the server follows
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
  var rows = state || Def.committee(s.id, kind).map(function (c) { var e = Def.examiner(c.examiner_id); return { id: e ? e.id : '', name: e ? e.name : '', role: c.role }; });
  if (!rows.length) {
    if (defense) {
      var n = USUAL_DEFENSE_MEMBERS[s.degree] || 3, sups = [r.supervisor, r.supervisor2].filter(Boolean);
      for (var i = 0; i < n; i++) rows.push({ name: '', role: i === 0 ? 'رئيساً' : 'عضواً' });
      (sups.length ? sups : ['']).forEach(function (sup) { var e = sup && Def.byName(sup); rows.push({ id: e ? e.id : '', name: e ? e.name : '', role: 'عضواً ومشرفاً' }); });
    } else rows = [{ name: '' }, { name: '' }];
  }
  var other = Def.committee(s.id, defense ? 'استلال' : 'مناقشة').map(function (c) { return c.examiner_id; });
  // Each member is chosen in a picker: the whole list opens on a click, typing narrows it (name, title, specialty or
  // workplace), × clears the choice, the pencil edits that examiner's details; keyboard: ↑ ↓ Enter Esc.
  var rowHtml = function (x, i) {
    var known = x.id && Def.examiner(x.id);
    return '<div class="df-mrow"><span class="num df-mi">' + (i + 1) + '</span>' +
      '<div class="df-pick"><input class="df-pin" name="m' + i + '" data-id="' + UI.esc(known ? x.id : '') + '" value="' + UI.esc(x.name || '') + '" placeholder="اختر الأستاذ أو اكتب اسمه" aria-label="العضو ' + (i + 1) + '" autocomplete="off"' +
        ' role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="df-lb' + i + '">' +
        '<span class="df-pbtns">' + (known ? '<button type="button" class="df-pedit" aria-label="تعديل بيانات الأستاذ" title="تعديل بيانات الأستاذ">' + Icon('edit', 15) + '</button>' : '') +
        (x.name ? '<button type="button" class="df-pclear" aria-label="مسح الاختيار" title="مسح الاختيار">' + Icon('close', 15) + '</button>' : '') + '</span>' +
        '<div class="df-plist" id="df-lb' + i + '" role="listbox" hidden></div></div>' +
      (defense ? '<select name="r' + i + '" aria-label="صفة العضو ' + (i + 1) + '">' + UI.options(DEFENSE_ROLES, x.role) + '</select>' : '') +
      '<button type="button" class="btn sm ghost df-del" data-i="' + i + '" aria-label="حذف العضو ' + (i + 1) + '">' + Icon('close', 16) + '</button></div>';
  };
  var form = UI.modal((defense ? 'لجنة المناقشة' : 'لجنة الاستلال') + ' — ' + s.name,
    '<div class="df-mrows" id="df-rows">' + rows.map(rowHtml).join('') + '</div>' +
    '<div class="row" style="gap:8px"><button type="button" class="btn sm" id="df-addrow">' + Icon('plus', 16) + 'عضو آخر</button><button type="button" class="btn sm" id="df-newex">' + Icon('user', 16) + 'أستاذ جديد في القاعدة</button></div>' +
    (defense ? '' : '<p class="muted small" style="margin:0">لا يجوز أن يكون عضو لجنة الاستلال من أعضاء لجنة المناقشة.</p>') +
    '<div id="df-check" aria-live="polite"></div>',
    [{ label: 'حفظ', cls: 'pri', onClick: function () { return save(false); } }, { label: 'حفظ رغم التعارض', cls: 'danger', onClick: function () { return save(true); } }, { label: 'إلغاء' }]);
  var read = function () {
    return [].slice.call(form.querySelectorAll('.df-mrow')).map(function (row) {
      var inp = row.querySelector('.df-pin'); return { id: inp.dataset.id || '', name: inp.value.trim(), role: defense ? row.querySelector('select').value : '' };
    });
  };
  var members = function (list) {
    var bad = [];
    var m = list.filter(function (x) { return x.name; }).map(function (x) {
      var e = (x.id && Def.examiner(x.id)) || Def.byName(x.name); if (!e) bad.push(x.name); return { examiner_id: e ? e.id : '', role: x.role };
    });
    return { members: m, unknown: bad };
  };
  var force = form.querySelector('button.danger'), main = form.querySelector('button.pri');
  var check = function () {
    var m = members(read()), html = '', clashes = [];
    if (m.unknown.length) html += '<div class="df-alert">غير موجود في قاعدة الأساتذة: ' + m.unknown.map(UI.esc).join('، ') + ' — اختره من القائمة، أو أضفه بزر «أستاذ جديد في القاعدة».</div>';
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
  var redraw = function (list, focusAt) { box.innerHTML = list.map(rowHtml).join(''); check(); if (focusAt != null) { var f = box.querySelectorAll('.df-pin')[focusAt]; if (f) f.focus(); } };
  var reopen = function (list) { committeeDialog(s, kind, list); };
  // ---- the picker ----
  var openList = function (inp) {
    var lb = inp.parentNode.querySelector('.df-plist'), q = normalizeArabic(inp.dataset.id ? '' : inp.value).trim();
    var taken = read().map(function (x) { return x.id || (Def.byName(x.name) || {}).id; }).filter(Boolean), mine = inp.dataset.id;
    var otherName = defense ? 'في لجنة الاستلال' : 'في لجنة المناقشة';
    var list = (App.db.examiners || []).filter(function (e) {
      return !q || [e.name, e.title, e.specialty, e.workplace].some(function (v) { return normalizeArabic(v || '').indexOf(q) >= 0; });
    }).sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); });
    lb.innerHTML = list.map(function (e, k) {
      var why = e.id !== mine && taken.indexOf(e.id) >= 0 ? 'في هذه اللجنة' : other.indexOf(e.id) >= 0 ? otherName : '';
      return '<div class="df-opt' + (why ? ' off' : '') + (e.id === mine ? ' cur' : '') + '" role="option" id="' + lb.id + '-' + k + '" data-id="' + UI.esc(e.id) + '" aria-disabled="' + !!why + '" aria-selected="' + (e.id === mine) + '">' +
        '<b>' + UI.esc(Def.exName(e)) + '</b><span>' + UI.esc([e.title, e.specialty, e.workplace === Def.OUR ? '' : e.workplace].filter(Boolean).join(' · ')) + (why ? ' — ' + why : '') + '</span></div>';
    }).join('') + (list.length ? '' : '<div class="df-opt empty">لا يوجد في القاعدة' + (inp.value.trim() ? ' — <button type="button" class="linkbtn df-padd">أضف «' + UI.esc(inp.value.trim()) + '»</button>' : '') + '</div>');
    lb.hidden = false; inp.setAttribute('aria-expanded', 'true');
    var cur = lb.querySelector('.df-opt.cur'); if (cur) cur.scrollIntoView({ block: 'nearest' });
  };
  var closeList = function (inp) { var lb = inp.parentNode.querySelector('.df-plist'); lb.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); };
  var choose = function (inp, id) {
    var e = Def.examiner(id); if (!e) return;
    var list = read(), i = [].indexOf.call(box.querySelectorAll('.df-pin'), inp);
    list[i].id = e.id; list[i].name = e.name; redraw(list);
    var next = box.querySelectorAll('.df-pin')[i]; if (next) next.focus();
  };
  var move = function (inp, d) {
    var lb = inp.parentNode.querySelector('.df-plist'), opts = [].slice.call(lb.querySelectorAll('.df-opt:not(.off):not(.empty)')); if (!opts.length) return;
    var at = opts.indexOf(lb.querySelector('.df-opt.act')); if (at >= 0) opts[at].classList.remove('act');
    var o = opts[(at + d + opts.length) % opts.length]; o.classList.add('act'); o.scrollIntoView({ block: 'nearest' }); inp.setAttribute('aria-activedescendant', o.id);
  };
  box.addEventListener('focusin', function (e) { if (e.target.classList.contains('df-pin')) openList(e.target); });
  box.addEventListener('focusout', function (e) { if (e.target.classList.contains('df-pin')) setTimeout(function () { if (document.activeElement !== e.target) closeList(e.target); }, 120); });
  box.addEventListener('input', function (e) {
    if (e.target.classList.contains('df-pin')) { e.target.dataset.id = ''; openList(e.target); }   // typing over a choice starts a new search
    check();
  });
  box.addEventListener('change', function (e) { if (!e.target.classList.contains('df-pin')) check(); });
  box.addEventListener('keydown', function (e) {
    var inp = e.target; if (!inp.classList.contains('df-pin')) return;
    var lb = inp.parentNode.querySelector('.df-plist');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (lb.hidden) openList(inp); move(inp, e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.key === 'Enter' && !lb.hidden) { var act = lb.querySelector('.df-opt.act') || (lb.querySelectorAll('.df-opt:not(.off):not(.empty)').length === 1 ? lb.querySelector('.df-opt:not(.off):not(.empty)') : null); if (act) { e.preventDefault(); choose(inp, act.dataset.id); } }
    else if (e.key === 'Escape' && !lb.hidden) { e.preventDefault(); e.stopPropagation(); closeList(inp); }
  });
  box.addEventListener('mousedown', function (e) { if (e.target.closest('.df-plist')) e.preventDefault(); });   // keep the field focused while choosing
  box.addEventListener('click', function (e) {
    var opt = e.target.closest('.df-opt'), pin = e.target.closest('.df-pick') && e.target.closest('.df-pick').querySelector('.df-pin');
    if (e.target.closest('.df-padd')) { var list0 = read(), i0 = [].indexOf.call(box.querySelectorAll('.df-pin'), pin), typed = pin.value.trim();
      return examinerDialog({ name: typed, degree: 'دكتوراه', workplace: Def.OUR }, function (ex) { if (ex) { list0[i0].id = ex.id; list0[i0].name = ex.name; } reopen(list0); }); }
    if (opt && !opt.classList.contains('off') && !opt.classList.contains('empty')) return choose(pin, opt.dataset.id);
    if (e.target.closest('.df-pclear')) { var l1 = read(), i1 = [].indexOf.call(box.querySelectorAll('.df-pin'), pin); l1[i1].id = ''; l1[i1].name = ''; return redraw(l1, i1); }
    if (e.target.closest('.df-pedit')) { var l2 = read(), i2 = [].indexOf.call(box.querySelectorAll('.df-pin'), pin);
      return examinerDialog(Def.examiner(pin.dataset.id), function (ex) { if (ex) { l2[i2].id = ex.id; l2[i2].name = ex.name; } reopen(l2); }); }
    if (e.target.classList.contains('df-pin') && e.target.parentNode.querySelector('.df-plist').hidden) openList(e.target);
    var b = e.target.closest('.df-del'); if (!b) return;
    var list = read(); list.splice(+b.dataset.i, 1); redraw(list);
  });
  form.querySelector('#df-addrow').onclick = function () { var list = read(); list.push({ id: '', name: '', role: 'عضواً' }); redraw(list, list.length - 1); };
  form.querySelector('#df-newex').onclick = function () {
    var list = read();
    examinerDialog(null, function (e) {
      if (e) { var empty = list.filter(function (x) { return !x.name; })[0]; if (empty) { empty.name = e.name; empty.id = e.id; } else list.push({ id: e.id, name: e.name, role: 'عضواً' }); }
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
  // a step waits for the one before it (the server refuses the same): its button is off and the reason shows under it
  var mine = (App.db.committee || []).filter(function (c) { return c.student_id === id; });
  var why = function (n, done) { return done ? '' : defenseStepBlocked(n, s, r, mine); };
  var btn = function (idA, label, cls, reason) {
    return lock ? '' : '<button class="btn sm ' + (reason ? '' : cls || '') + '" id="' + idA + '"' + (reason ? ' disabled title="' + UI.esc(reason) + '"' : '') + '>' + label + '</button>';
  };
  var fileWhy = defenseFileBlocked(s, r);
  // the notice at the top says why the whole file waits; otherwise each waiting step says what comes first
  var wait = function (reason) { return reason && !lock && !fileWhy ? '<p class="df-line muted df-wait">' + UI.esc(reason) + '</p>' : ''; };
  var step = function (n, key, title, body, actions) {
    var done = st.done > n - 1 || st.key === 'issued' || st.key === 'held', next = st.done === n - 1 && !lock && !defenseFileBlocked(s, r);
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
      '<div class="row" style="gap:8px">' + (closed ? '' : defenseFileBlocked(s, r) && !r.dossier_date ? '<span class="pill">بانتظار خطوات البحث</span>' : Def.stagePill(st)) + '<a class="btn sm" href="#student-' + UI.esc(id) + '">صفحة الطالب</a></div></section>' +
    (closed ? '<div class="panel"><p class="muted" style="margin:0">' + closed + '؛ يُفتح ملف المناقشة بعدها.</p></div></div>' :
    (grad ? '<p class="df-note" style="display:block;margin-bottom:14px">الطالب خريج: ملف مناقشته للعرض فقط.</p>' : '') +
    (fileWhy && !lock ? '<div class="panel df-blocked"><p style="margin:0">' + UI.esc(fileWhy) + '، في <a href="#student-' + UI.esc(id) + '">صفحة الطالب</a>.</p></div>' : '') +
    '<section class="panel sec"><h2>خطوات ملف المناقشة</h2><ol class="steps">' +
      step(1, 'dossier', 'استلام المحضر من مقررية العمادة',
        (r.dossier_date ? '<p class="df-line">استُلم في ' + date(r.dossier_date) + (r.dept_letter_no ? ' · كتاب القسم باللجنة المرقم ' + val(r.dept_letter_no) + ' في ' + date(r.dept_letter_date) : '') + (r.plag_ratio ? ' · نسبة الاستلال ' + val(r.plag_ratio + '%') : '') + '</p>' : '') +
        '<p class="df-line muted">في المحضر: ' + (s.degree === 'دبلوم عالي' ? '' : 'التقويم العلمي ' + (r.sci_evaluator ? UI.esc(r.sci_evaluator) + (r.sci_grade ? ' (' + UI.esc(r.sci_grade) + ')' : '') : '<i>لم يُسجَّل في خطوات البحث</i>') + ' · ') +
          'المقيّم اللغوي ' + (r.lang_evaluator ? UI.esc(r.lang_evaluator) : '<i>لم يُسجَّل</i>') + '</p>',
        btn('df-b1', r.dossier_date ? 'تعديل' : 'تسجيل الاستلام', r.dossier_date ? '' : 'pri', why(1, !!r.dossier_date))) +
      step(2, 'defense', 'لجنة المناقشة',
        (defense.length ? '' : wait(why(2))) + (defense.length ? '<div class="df-scroll" tabindex="0"><table class="df-ctable"><thead><tr><th>ت</th><th>الاسم</th><th>اللقب العلمي</th><th>التخصص الدقيق</th><th>مكان العمل</th><th>العضوية</th></tr></thead><tbody>' + trs + '</tbody></table></div>' : ''),
        btn('df-b2', defense.length ? 'تعديل اللجنة' : 'تسجيل اللجنة', defense.length || st.key !== 'defense' ? '' : 'pri', why(2, !!defense.length))) +
      step(3, 'plag', 'لجنة الاستلال',
        (plag.length ? '' : wait(why(3))) + (plag.length ? '<div class="df-chips">' + plag.map(function (c) { return '<span>' + UI.esc(Def.exName(Def.examiner(c.examiner_id))) + '</span>'; }).join('') + '</div>' : ''),
        btn('df-b3', plag.length ? 'تعديل' : 'تسجيل اللجنة', plag.length || st.key !== 'plag' ? '' : 'pri', why(3, !!plag.length))) +
      step(4, 'confirm', 'تأكيد القسم لمعلومات الأعضاء',
        '<label class="df-tick"><input type="checkbox" id="df-tick"' + (r.confirmed_at ? ' checked' : '') + (lock || (why(4) && !r.confirmed_at) ? ' disabled' : '') + '> تم التأكد من القسم أن أسماء الأعضاء وألقابهم وتخصصاتهم وأماكن عملهم صحيحة وحديثة</label>' +
        (r.confirmed_at ? '<p class="df-line muted">تم التأكيد من قبل الموظف المسؤول في ' + date(r.confirmed_at) + '</p>' : !why(4) ? '<p class="df-line muted">بعد التأكد من القسم هاتفياً أشّر هنا.</p>' : wait(why(4))),
        '') +
      step(5, 'date', 'موعد المناقشة',
        (r.defense_date ? '<p class="df-line">' + Def.dayName(r.defense_date) + ' ' + date(r.defense_date) + (r.defense_time ? ' · الساعة ' + val(r.defense_time) : '') + ' · ' + UI.esc(r.defense_hall || DEFENSE_HALL) + '</p>' : '') +
        (r.clash_note ? '<div class="df-alert">تعارض مقبول: ' + UI.esc(r.clash_note) + '</div>' : '') + wait(why(5, !!r.defense_date)),
        btn('df-b5', r.defense_date ? 'تعديل' : 'تحديد الموعد', r.defense_date || st.key !== 'date' ? '' : 'pri', why(5, !!r.defense_date))) +
      step(6, 'order', 'الأمر الإداري',
        r.defense_order ? '<p class="df-line">صدر بالرقم ' + val(r.defense_order) + ' في ' + date(r.defense_order_date) + (r.defense_date && r.defense_date > today ? ' · المناقشة بعد ' + val(UI.days(today, r.defense_date)) + ' يوماً' : '') + '</p>'
          : '<p class="df-line muted">' + (orderReady ? 'كل الخطوات مكتملة: سجّل رقم الأمر وتاريخه.' : 'يصدر بعد اكتمال الخطوات السابقة.') + '</p>',
        r.defense_order ? btn('df-b6', 'تعديل') : (lock ? '' : '<button class="btn sm' + (orderReady ? ' pri' : '') + '" id="df-b6"' + (orderReady ? '' : ' disabled') + '>إصدار الأمر الإداري</button>')) +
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
  on('#df-b5', function () {
    var ids = Def.committee(id, 'مناقشة').map(function (c) { return c.examiner_id; });
    var form = UI.modal('موعد المناقشة — ' + s.name,
      '<div class="form"><label class="f">تاريخ المناقشة<input type="date" name="defense_date" value="' + UI.esc(r.defense_date || '') + '"></label>' +
      '<label class="f">الساعة<input type="time" name="defense_time" value="' + UI.esc(r.defense_time || '09:00') + '"></label>' +
      '<label class="f" style="grid-column:1/-1">القاعة<input name="defense_hall" value="' + UI.esc(r.defense_hall || DEFENSE_HALL) + '"></label></div><div id="df-clash" aria-live="polite"></div>',
      [{ label: 'حفظ', cls: 'pri', onClick: function (f) { if (clashes.length || holiday) { f.querySelector('[name=defense_date]').focus(); return false; } return save(f, false); } },
        { label: 'حفظ رغم التعارض', cls: 'danger', onClick: function (f) { return save(f, true); } }, { label: 'إلغاء' }]);
    var clashes = [], holiday = false, main = form.querySelector('button.pri'), force = form.querySelector('button.danger');
    var check = function () {
      var d = form.querySelector('[name=defense_date]').value, box = form.querySelector('#df-clash');
      // Friday and Saturday are holidays: no defense, not even «رغم التعارض»
      holiday = !!d && [5, 6].indexOf(new Date(d + 'T12:00:00Z').getUTCDay()) >= 0;
      if (holiday) {
        var near = Def.freeDays(id, d, ids, 2);
        box.innerHTML = '<div class="df-alert" role="alert"><div><b>' + Def.dayName(d) + ' عطلة</b>: تُعقد المناقشات من الأحد إلى الخميس.' +
          (near.length ? '<div class="df-free">أقرب الأيام الخالية: ' + near.map(function (x) { return Def.dayName(x) + ' ' + UI.fmt(x); }).join('، ') + '</div>' : '') + '</div></div>';
        main.textContent = 'اختيار يوم آخر'; force.hidden = true; clashes = []; return;
      }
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
      '<p class="muted small" style="margin:0">يظهر الرقم والتاريخ في صفحة الطالب أيضاً (خطوة الأمر الإداري والمناقشة).' + (r.defense_order ? ' لإلغاء الأمر امسح رقمه واحفظ.' : '') + '</p>',
      [{ label: 'حفظ', cls: 'pri', onClick: async function (f) {
        var x = UI.formData(f); if (x.defense_order && !x.defense_order_date) throw new Error('أدخل تاريخ الأمر');
        if (!x.defense_order) x.defense_order_date = '';
        await Api.call('saveDefense', { student_id: id, patch: x });
        UI.toast(x.defense_order ? 'صدر الأمر الإداري' : 'أُلغي رقم الأمر'); App.render();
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
    '<p class="muted small" style="margin-top:10px">يظهر هنا الطالب بعد تسجيل التسليم للمقيّمين اللغوي والعلمي في صفحته (اللغوي فقط للدبلوم)، فيبدأ ملف مناقشته باستلام المحضر.</p>';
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
  // The month in seven columns, Sunday first. Friday and Saturday are shown so the week reads as it is, as holidays:
  // no defense can be set on them. The month fills the space on the screen, without scrolling.
  var today = App.today(), S = DcalState;
  if (!S.ym) S.ym = today.slice(0, 7);
  var y = +S.ym.slice(0, 4), m = +S.ym.slice(5, 7), first = S.ym + '-01';
  var last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), lead = new Date(first + 'T12:00:00Z').getUTCDay();
  var MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
  var cls = { 'ماجستير': '', 'دكتوراه': 'phd', 'دبلوم عالي': 'dip' };
  var holiday = function (x) { var wd = new Date(x + 'T12:00:00Z').getUTCDay(); return wd === 5 || wd === 6; };
  var days = [], monthDays = [], count = 0, clashDays = 0;
  for (var d = first; d <= last; d = Def.addDays(d, 1)) {
    days.push(d); var L = Def.onDay(d);
    if (L.length) { monthDays.push(d); count += L.length; if (d >= today && Def.dayClashes(L).length) clashDays++; }
  }
  var weeks = Math.ceil((lead + days.length) / 7);
  if (!S.sel || S.sel.slice(0, 7) !== S.ym) S.sel = today.slice(0, 7) === S.ym ? (monthDays.filter(function (x) { return x >= today; })[0] || today) : (monthDays[0] || first);
  var chip = function (s) {
    var r = Def.research(s.id);
    return '<span class="df-chip ' + cls[s.degree] + (r.defense_order ? '' : ' draft') + '" title="' + UI.esc(s.name + ' · ' + s.degree + (r.defense_time ? ' · ' + r.defense_time : '')) + '">' +
      '<b>' + UI.esc(Def.shortName(s.name)) + '</b>' + (r.defense_time ? '<span class="num">' + UI.esc(r.defense_time.replace(/^0/, '')) + '</span>' : '') + '</span>';
  };
  var cell = function (d) {
    var list = Def.onDay(d), clash = d >= today && Def.dayClashes(list).length, off = holiday(d);
    var c = ['df-day'];
    if (off) c.push('off'); if (d === today) c.push('is-today'); if (d === S.sel) c.push('sel');
    if (list.length) c.push(clash ? 'clash' : d < today ? 'past' : 'has');
    return '<div class="' + c.join(' ') + '" data-d="' + d + '" tabindex="0" role="button" title="' + Def.dayName(d) + ' ' + UI.fmt(d) + (off ? ' — عطلة' : '') + '">' +
      '<div class="df-dn"><b class="num">' + (+d.slice(8)) + '</b>' + (list.length ? '<span class="df-cnt num" title="' + list.length + ' ' + (list.length > 2 && list.length < 11 ? 'مناقشات' : list.length === 2 ? 'مناقشتان' : 'مناقشة') + '">' + list.length + '</span>' : '') + '</div>' +
      '<div class="df-chipbox">' + list.map(chip).join('') + '</div>' +
      // badges at the foot of the tile, as on the attendance calendar
      (clash || (off && !list.length) ? '<div class="df-foot">' + (clash ? '<span class="df-ctag">تعارض</span>' : '<span class="df-hol">عطلة</span>') + '</div>' : '') + '</div>';
  };
  var card = function (s) {
    var r = Def.research(s.id), st = Def.stage(s), c = Def.committee(s.id, 'مناقشة');
    return '<div class="df-card"><div class="t"><a href="#dfile-' + UI.esc(s.id) + '">' + UI.esc(s.name) + '</a>' + Def.stagePill(st) + '</div>' +
      '<div class="m">' + UI.esc(s.degree + ' · ' + s.dept) + (r.defense_time ? ' · الساعة <span class="num">' + UI.esc(r.defense_time.replace(/^0/, '')) + '</span>' : '') + ' · ' + UI.esc(r.defense_hall || DEFENSE_HALL) + '</div>' +
      (c.length ? '<ol>' + c.map(function (x) { return '<li>' + UI.esc(Def.exName(Def.examiner(x.examiner_id))) + ' <i>— ' + UI.esc(x.role) + '</i></li>'; }).join('') + '</ol>' : '<p class="muted small" style="margin:0">لم تُسجَّل اللجنة بعد</p>') +
      '<div style="margin-top:10px"><a class="btn sm" href="#dfile-' + UI.esc(s.id) + '">فتح الملف</a></div></div>';
  };
  var selList = Def.onDay(S.sel), selClash = S.sel >= today ? Def.dayClashes(selList) : [];
  var agenda = monthDays.map(function (d) { var L = Def.onDay(d); return '<div class="df-ag ' + (d >= today && Def.dayClashes(L).length ? 'clash' : d < today ? 'past' : 'has') + '"><h3>' + Def.dayName(d) + ' ' + UI.fmt(d) + '</h3>' + L.map(function (s) { return '<a href="#dfile-' + UI.esc(s.id) + '" class="df-aglink">' + chip(s) + '</a>'; }).join('') + '</div>'; }).join('');
  var blanks = function (n) { var h = ''; for (var i = 0; i < n; i++) h += '<div class="df-blank" aria-hidden="true"></div>'; return h; };
  var sub = (count ? count + (count > 2 && count < 11 ? ' مناقشات' : count === 2 ? ' مناقشتان' : count === 1 ? ' مناقشة' : ' مناقشة') + ' في هذا الشهر' : 'لا مناقشات في هذا الشهر') +
    (clashDays ? ' · ' + (clashDays === 1 ? 'يوم واحد فيه تعارض' : clashDays + ' أيام فيها تعارض') : '') + ' · المناقشات من الأحد إلى الخميس';
  el.innerHTML = '<div class="df-calhead"><div class="df-month"><button class="df-arrow" id="dc-prev" aria-label="الشهر السابق" title="الشهر السابق">' + Icon('chevr', 20) + '</button>' +
      '<div><h1>' + MONTHS[m - 1] + ' <span class="num">' + y + '</span></h1><p>' + UI.esc(sub) + '</p></div>' +
      '<button class="df-arrow" id="dc-next" aria-label="الشهر التالي" title="الشهر التالي">' + Icon('chevl', 20) + '</button></div>' +
      '<button class="btn sm" id="dc-today">' + Icon('calendar', 16) + 'اليوم</button></div>' +
    '<div class="df-wrap"><div class="df-main"><div class="df-cal" style="--weeks:' + weeks + '">' +
      '<div class="df-wh">' + Def.DAYS.map(function (x, i) { return '<div class="' + (i >= 5 ? 'off' : '') + '">' + x + '</div>'; }).join('') + '</div>' +
      '<div class="df-grid">' + blanks(lead) + days.map(cell).join('') + blanks(weeks * 7 - lead - days.length) + '</div></div>' +
      '<div class="df-agenda">' + (agenda || '<p class="muted">لا مناقشات في هذا الشهر</p>') + '</div>' +
      '<div class="df-legend"><span><i class="lg-has"></i>يوم فيه مناقشات (الرقم: عددها)</span><span><i class="lg-clash"></i>تعارض</span><span><i class="lg-past"></i>نوقشت</span><span><i class="lg-off"></i>عطلة</span>' +
      '<span><i class="lg-dot"></i>ماجستير</span><span><i class="lg-dot phd"></i>دكتوراه</span><span><i class="lg-dot dip"></i>دبلوم عالٍ</span>' +
      '<span><i class="lg-dot ring"></i>لم يصدر أمرها بعد</span></div></div>' +
    '<aside class="df-side" aria-live="polite"><h2>' + Def.dayName(S.sel) + ' ' + UI.fmt(S.sel) + '</h2>' +
      (selClash.length ? '<div class="df-alert" role="alert">تعارض: ' + selClash.map(UI.esc).join('؛ ') + '</div>' : '') +
      (selList.length ? selList.map(card).join('') : '<p class="muted">' + (holiday(S.sel) ? 'عطلة: لا تُعقد فيها مناقشات.' : 'لا مناقشات في هذا اليوم.') + '</p>') + '</aside></div>';
  var go = function (delta) { var dd = new Date(Date.UTC(y, m - 1 + delta, 1)); S.ym = dd.toISOString().slice(0, 7); S.sel = ''; Views.dcal(el); };
  el.querySelector('#dc-prev').onclick = function () { go(-1); };
  el.querySelector('#dc-next').onclick = function () { go(1); };
  el.querySelector('#dc-today').onclick = function () { S.ym = today.slice(0, 7); S.sel = today; Views.dcal(el); };
  var cal = el.querySelector('.df-cal');
  var pick = function (e) {
    var day = e.target.closest('.df-day'); if (!day) return;
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault(); S.sel = day.dataset.d; Views.dcal(el);
  };
  cal.addEventListener('click', pick); cal.addEventListener('keydown', pick);
  // The month fills the space left on the screen, so the page does not scroll; a busy day shows «+N» for the rest.
  var fit = function () {
    if (!document.body.contains(cal)) return window.removeEventListener('resize', onResize);
    if (getComputedStyle(cal).display === 'none') return;
    var legend = el.querySelector('.df-legend'), grid = cal.querySelector('.df-grid'), cs = getComputedStyle(cal), gs = getComputedStyle(grid);
    var pad = parseFloat(cs.paddingBottom) + parseFloat(cs.borderBottomWidth), gap = parseFloat(gs.rowGap) || 0;
    var avail = window.innerHeight - grid.getBoundingClientRect().top - window.scrollY * 0 - pad - legend.offsetHeight - 10 - 26;
    var rowh = Math.max(58, Math.floor((avail - gap * (weeks - 1)) / weeks));
    cal.style.setProperty('--rowh', rowh + 'px');
    el.querySelector('.df-side').style.maxHeight = (cal.offsetHeight + 10 + legend.offsetHeight) + 'px';
    cal.querySelectorAll('.df-chipbox').forEach(function (box) {
      var chips = [].slice.call(box.children), more = box.querySelector('.df-more'); if (more) more.remove();
      chips = chips.filter(function (c) { return !c.classList.contains('df-more'); });
      chips.forEach(function (c) { c.hidden = false; });
      var hidden = 0;
      while (box.scrollHeight > box.clientHeight + 1 && chips.length - hidden > 0) { chips[chips.length - 1 - hidden].hidden = true; hidden++; }
      if (hidden) {
        var tag = document.createElement('span'); tag.className = 'df-more'; tag.textContent = '+' + hidden + ' أخرى'; box.appendChild(tag);
        if (box.scrollHeight > box.clientHeight + 1 && hidden < chips.length) { chips[chips.length - 1 - hidden].hidden = true; tag.textContent = '+' + (hidden + 1) + ' أخرى'; }
      }
    });
  };
  var t = null, onResize = function () { clearTimeout(t); t = setTimeout(fit, 120); };
  window.addEventListener('resize', onResize);
  fit();
};

// ---------- Examiners ----------
Views.dex = async function (el) {
  var F = DexFilter, today = App.today();
  el.innerHTML = '<div class="df-head"><h1>الأساتذة</h1><div class="row" style="gap:8px"><button class="btn sm ghost" id="dx-tpl">' + Icon('download', 16) + 'نموذج Excel</button>' +
    '<label class="btn" id="dx-imp">' + Icon('upload', 17) + 'استيراد من Excel<input type="file" id="dx-file" accept=".xlsx,.xls,.csv" hidden></label>' +
    '<button class="btn pri" id="dx-add">' + Icon('plus', 17) + 'إضافة أستاذ</button></div></div><section class="tbl"><div class="tbar">' +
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
  document.getElementById('dx-tpl').onclick = examinerTemplate;
  document.getElementById('dx-file').onchange = function (e) { var f = e.target.files[0]; e.target.value = ''; if (f) examinerImport(f); };
  document.getElementById('dxb').addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (b) examinerDialog(Def.examiner(b.dataset.x)); });
  draw();
};
