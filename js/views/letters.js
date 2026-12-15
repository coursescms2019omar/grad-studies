// Letters screen on the old «منظومة التأييدات» mechanism: search on the side, student card, one coloured button per letter type, status bar.
Views.letters = async function (el, id) {
  var rows = await App.loadRows(), types = App.boot.letterTypes.filter(function (t) { return t.active !== 'لا'; }), cur = null;
  el.innerHTML = '<div class="ph"><div><h1>كتب التأييد</h1><p class="sub">ابحث عن الطالب، ثم اضغط زر الكتاب فينزل ملف Word مملوءاً وقابلاً للتعديل.</p></div></div>' +
    '<div class="letters"><aside class="panel side"><label class="f">اسم الطالب<input id="l-q" type="search" placeholder="اكتب الاسم ثم Enter" autocomplete="off"></label>' +
    '<div class="results" id="l-res"></div></aside>' +
    '<section class="panel"><div id="l-card"></div><label class="f" style="margin-top:14px">الجهة المعنون إليها الكتاب<input id="l-rcp" list="l-rcps" placeholder="فارغ = الجهة المعتادة لكل كتاب"></label>' +
    '<datalist id="l-rcps">' + App.boot.recipients.slice().sort(function (a, b) { return b.uses - a.uses; }).map(function (r) { return '<option value="' + UI.esc(r.name) + '">'; }).join('') + '</datalist>' +
    '<div class="lbtns" id="l-btns">' + types.map(function (t, i) {
      return '<button class="lbtn" data-i="' + i + '" style="--c:' + UI.esc(t.color || '#5b5bd6') + '" disabled>' + Icon('file', 22) + '<span>' + UI.esc(t.name) + '</span></button>'; }).join('') + '</div>' +
    '<div id="l-hist"></div><div class="status">' + Icon('clock', 18) + '<span id="l-status" role="status">جاهز، اختر طالباً</span></div></section></div>';
  var q = document.getElementById('l-q'), res = document.getElementById('l-res'), status = function (m) { document.getElementById('l-status').textContent = m; };

  function search() {
    var v = q.value.trim(), list = rows.filter(function (r) { return !v || matchesSearch(r.student.name, v); })
      .sort(function (a, b) { return a.student.name.localeCompare(b.student.name, 'ar'); }).slice(0, 60);
    res.innerHTML = list.length ? list.map(function (r) { var s = r.student;
      return '<button data-id="' + UI.esc(s.id) + '" class="' + (cur && cur.student.id === s.id ? 'on' : '') + '">' + UI.esc(s.name) + '<small>' + UI.esc(s.dept + '، ' + s.degree + '، ' + s.status) + '</small></button>'; }).join('')
      : '<p class="empty">لا نتائج</p>';
    return list;
  }
  async function pick(sid) {
    status('جاري تحميل بيانات الطالب…');
    cur = await Api.call('getStudent', { id: sid });
    var s = cur.student;
    document.getElementById('l-card').innerHTML = '<div class="who-card"><span class="who-ic" aria-hidden="true">' + Icon('cap', 40) + '</span><div><div class="chosen">' + UI.esc(s.name) + '</div>' +
      '<p class="muted" style="margin:4px 0 8px">' + UI.esc([s.degree, s.dept, s.spec_exact !== s.dept ? s.spec_exact : '', 'قبول ' + (s.admit_year || '—')].filter(Boolean).join('، ')) + '</p>' +
      '<div class="row">' + UI.pill(s.status) + (s.gender ? '<span class="pill">' + UI.esc(s.gender) + '</span>' : '<span class="pill bad">الجنس غير مسجل — لا يمكن إصدار كتاب</span>') +
      '<a href="#student-' + encodeURIComponent(s.id) + '" style="font-size:14px">صفحة الطالب</a></div></div></div>';
    el.querySelectorAll('.lbtn').forEach(function (b) { b.disabled = !s.gender; });
    hist(); search();
    if (location.hash !== '#letters-' + s.id) history.replaceState(null, '', '#letters-' + s.id);
    status('جاهز: ' + s.name);
  }
  function hist() {
    var L = cur.letters.slice().reverse().slice(0, 5);
    document.getElementById('l-hist').innerHTML = L.length ? '<h2 style="margin:22px 0 6px;font-size:16px">آخر الكتب لهذا الطالب</h2><ul class="timeline">' +
      L.map(function (l) { return '<li style="padding:6px 0;border-top:1px solid var(--line);font-size:14px;display:flex;justify-content:space-between;gap:8px"><span>' + UI.esc(l.letter_type) +
        ' <span class="muted">— ' + UI.esc(l.recipient) + '</span></span><span class="num muted">' + UI.fmt(l.issued_at) + '</span></li>'; }).join('') + '</ul>' : '';
  }
  async function issue(t, extras) {
    var s = cur.student, recipient = document.getElementById('l-rcp').value.trim() || t.default_recipient || '';
    if (Number(t.linked_step) === 4) { var rule = researchClosedReason(s, cur.courses, cur.exams) || researchStepRules(s, cur.research).blockedStep4Reason; if (rule) throw new Error(rule); }
    status('جاري تجهيز «' + t.name + '»…');
    // «اسم_الموظف» comes from the current data, so a name changed in the settings shows in the very next letter.
    var data = buildLetterData(s, cur.research, App.boot.settings, extras || {}, recipient, App.Local.writerName(App.db), App.today());
    var buf = await Api.call('getTemplate', { letterType: t.name });
    var doc = new docxtemplater(prepareZip(new PizZip(buf), OLD_FIELD_ALIASES), { delimiters: { start: '«', end: '»' }, paragraphLoop: true, linebreaks: true, nullGetter: function () { return ''; } });
    doc.render(data);
    var blob = doc.getZip().generate({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    var fname = s.name.split(' ').slice(0, 2).join(' ') + ' - ' + t.name + '.docx';
    await UI.saveFile(fname, blob);
    // The letter is recorded at once here and reaches the sheet in the background (retried if the connection drops).
    await Api.call('logLetter', { student_id: s.id, letter_type: t.name, recipient: recipient, extras: extras || {} });
    cur.letters.push({ id: '', letter_type: t.name, recipient: recipient, issued_at: new Date().toISOString(), letter_no: '' }); hist();
    status('✓ صدر «' + t.name + '» لـ ' + s.name + ' — افتح الملف من مجلد التنزيلات');
  }
  el.querySelector('#l-btns').addEventListener('click', function (e) {
    var b = e.target.closest('.lbtn'); if (!b || !cur) return;
    var t = types[+b.dataset.i], run = function (x) { return issue(t, x).catch(function (err) { status('✗ ' + err.message); UI.toast(err.message, true); }); };
    if (!t.extra_fields) return run();
    var fields = t.extra_fields.split(/[،,]/).map(function (x) { return x.trim(); }).filter(Boolean);
    UI.modal(t.name, fields.map(function (f, i) { return '<label class="f">' + UI.esc(f) + '<input name="x' + i + '"></label>'; }).join(''),
      [{ label: 'إصدار الكتاب', cls: 'pri', onClick: function (form) {
        var v = UI.formData(form), extras = {};
        fields.forEach(function (f, i) { extras[f.replace(/\s+/g, '_')] = v['x' + i]; });
        if (fields.some(function (f, i) { return !v['x' + i]; })) throw new Error('أكمل الحقول');
        run(extras);
      } }, { label: 'إلغاء' }]);
  });
  q.addEventListener('input', search);
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var first = search()[0]; if (first) pick(first.student.id); } });
  res.addEventListener('click', function (e) { var b = e.target.closest('button[data-id]'); if (b) pick(b.dataset.id); });
  document.getElementById('l-card').innerHTML = '<div class="who-card"><span class="who-ic muted" aria-hidden="true">' + Icon('search', 34) + '</span><div><div class="chosen muted">لم يُختر طالب بعد</div><p class="small" style="margin:4px 0 0">ابدأ بكتابة الاسم في مربع البحث.</p></div></div>';
  search();
  if (id) await pick(id); else q.focus();
};
