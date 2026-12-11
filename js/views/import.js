// Import a new cohort from Excel: download the template, upload, colour-coded preview, then add the good rows.
var IMPORT_COLS = ['name', 'gender', 'mother', 'dept', 'spec_general', 'spec_exact', 'degree', 'channel', 'start_date'];
Views.import = async function (el) {
  var T = function (k) { return App.title('students', k); }, preview = [];
  el.innerHTML = '<div class="ph"><div><h1>استيراد دفعة جديدة من Excel</h1><p class="sub">للمقبولين في سنة ' + UI.esc(App.boot.settings.academic_year || '') + ' فقط. الأعمدة: ' + IMPORT_COLS.map(T).join('، ') + '.</p></div></div>' +
    '<div class="grid2"><div class="panel"><h2>تنزيل القالب</h2><p class="muted" style="margin-top:0">ملف Excel فارغ بالأعمدة المطلوبة وبصف مثال واحد. يمكن أن يكون ترتيب الأعمدة مختلفاً في ملفكم.</p>' +
    '<button class="btn" id="i-tpl">' + Icon('download', 17) + 'تنزيل قالب الاستيراد</button></div>' +
    '<div class="panel"><h2>رفع ملف المقبولين</h2><label class="drop">' + Icon('sheet', 30) + '<span id="i-fname"><b>اختر ملف Excel</b> أو اسحبه إلى هنا (‎.xlsx أو ‎.xls)</span><input type="file" id="i-file" accept=".xlsx,.xls,.csv"></label>' +
    (APP_CONFIG.DEMO ? '<button class="btn ghost" id="i-sample" style="margin-top:10px">جرّب بملف نموذجي فيه أخطاء مقصودة</button>' : '') + '</div></div>' +
    '<section class="panel sec" id="i-prev" hidden><div class="row" style="justify-content:space-between"><h2 style="margin:0">معاينة قبل الاستيراد</h2><div class="row" id="i-sum"></div></div>' +
    '<p class="muted" style="font-size:13.5px">أخضر سليم، أصفر يُستورد مع ملاحظة، أحمر لا يُستورد حتى يُصحَّح في الملف.</p>' +
    '<div class="tbl scroll"><table class="stack"><thead><tr><th>الصف</th><th>الاسم</th><th>القسم</th><th>الشهادة</th><th>التخصص الدقيق</th><th>المباشرة</th><th>الملاحظات</th></tr></thead><tbody id="i-body"></tbody></table></div>' +
    '<div class="row" style="margin-top:14px"><button class="btn pri" id="i-go">استيراد</button></div></section>';
  var rows = await App.loadRows();

  document.getElementById('i-tpl').onclick = function () {
    var ws = XLSX.utils.aoa_to_sheet([IMPORT_COLS.map(T), ['محمد أحمد علي حسن', 'ذكر', 'فاطمة محمود', 'الرياضيات', 'الرياضيات', 'بحتة', 'ماجستير', 'عامة', '2026/11/02']]);
    ws['!cols'] = IMPORT_COLS.map(function () { return { wch: 20 }; });
    var wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, 'المقبولون');
    var out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    UI.saveFile('قالب استيراد المقبولين.xlsx', new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
      .catch(function (e) { UI.toast(e.message, true); });
  };
  document.getElementById('i-file').onchange = async function (e) {
    var file = e.target.files[0]; if (!file) return;
    document.getElementById('i-fname').textContent = file.name;
    try {
      var wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      show(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }));
    } catch (x) { UI.toast('تعذرت قراءة الملف: ' + x.message, true); }
  };
  var sb = document.getElementById('i-sample');
  if (sb) sb.onclick = function () {
    var y = String(App.today()).slice(0, 4);
    show([['كشف المقبولين في الدراسات العليا ' + (App.boot.settings.academic_year || '')], [],
      ['ت', 'الاسم الرباعي', 'الجنس', 'اسم الأم', 'القسم', 'التخصص العام', 'التخصص الدقيق', 'الشهادة', 'قناة القبول', 'تاريخ المباشرة'],
      [1, 'عبد الله ياسر محمود الحمداني', 'ذكر', 'نادية قاسم', 'علوم الحاسوب', 'علوم في علوم الحاسوب', 'علوم الحاسوب', 'ماجستير', 'عامة', y + '/11/02'],
      [2, 'شهد مؤيد صالح الطائي', 'انثى', 'سناء أحمد', 'الرياضيات', 'الرياضيات', 'بحث', 'الماجستير', 'خاصة', '2/11/' + y],
      [3, 'ياسين عمار خليل النعيمي', 'ذكر', '', 'الرياضيات', 'الرياضيات', 'حاسوبية', 'دكتوراه', 'عامة', y + '/11/09'],
      [4, 'زهراء علاء حسين العبيدي', 'أنثى', 'رنا سامي', 'الشبكات', 'الشبكات', 'الشبكات', 'دبلوم', 'امتيازات', y + '/11/02'],
      [5, 'أحمد سالم يونس الحمداني', 'ذكر', 'زينب علي', 'علوم الحاسوب', 'علوم الحاسوب', 'علوم الحاسوب', 'ماجستير', 'عامة', rows[0].student.start_date],
      [6, 'كرار مهدي جواد الربيعي', 'ذكر', 'هيفاء علي', 'الفيزياء', 'الفيزياء', 'الفيزياء', 'ماجستير', 'عامة', y + '/11/02'],
      [7, 'رسل ثائر نوفل الجبوري', 'أنثى', 'منال حازم', 'البرمجيات', 'البرمجيات', 'البرمجيات', 'ماجستير', 'النفقة الخاصة', 'لاحقاً']]);
  };
  function show(rows2d) {
    preview = buildPreview(rows2d, App.boot.synonyms || [], rows.map(function (r) { return r.student; }), App.boot.lists);
    var n = function (l) { return preview.filter(function (p) { return p.level === l; }).length; };
    document.getElementById('i-prev').hidden = false;
    document.getElementById('i-sum').innerHTML = '<span class="pill ok">سليم ' + n('ok') + '</span><span class="pill warn">ملاحظة ' + n('warn') + '</span><span class="pill bad">خطأ ' + n('error') + '</span>';
    document.getElementById('i-body').innerHTML = preview.map(function (p) { var x = p.data;
      return '<tr class="prev-' + p.level + '"><td data-l="الصف" class="num">' + p.rowNumber + '</td><td data-l="الاسم">' + UI.esc(x.name || '—') + '</td><td data-l="القسم">' + UI.esc(x.dept || '—') +
        '</td><td data-l="الشهادة">' + UI.esc(x.degree || '—') + '</td><td data-l="التخصص">' + UI.esc(x.spec_exact || '—') + '</td><td data-l="المباشرة" class="num">' + UI.fmt(x.start_date) +
        '</td><td data-l="الملاحظات" class="' + (p.level === 'error' ? 'err' : 'muted') + '" style="font-size:13.5px">' + UI.esc(p.messages.join('، ') || '✓') + '</td></tr>'; }).join('');
    var ok = n('ok') + n('warn'), go = document.getElementById('i-go');
    go.textContent = ok ? 'استيراد ' + ok + ' طالباً' + (n('error') ? ' وترك ' + n('error') + ' بخطأ' : '') : 'لا توجد صفوف صالحة';
    go.disabled = !ok;
    document.getElementById('i-prev').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  document.getElementById('i-go').onclick = async function () {
    var good = preview.filter(function (p) { return p.level !== 'error'; }).map(function (p) { return p.data; }), go = this;
    UI.busy(go, true); go.innerHTML = '<i class="spin"></i>جاري استيراد ' + good.length + ' طالباً…';
    try {
      var out = await Api.call('importStudents', { rows: good });
      App.rows = null; UI.toast('استُورد ' + out.added.length + ' طالباً');
      el.querySelector('#i-prev').innerHTML = '<h2>تم الاستيراد</h2><p>أُضيف ' + out.added.length + ' طالباً. ' +
        '<a href="#students">افتح قائمة الطلبة</a> أو <a href="#courses">أدخل نتائج الكورسات لاحقاً</a>.</p>';
    } catch (x) { UI.toast(x.message, true); }
    finally { UI.busy(go, false); }
  };
};
