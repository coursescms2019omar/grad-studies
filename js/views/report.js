// Report: students whose term ends within three months (the last day included), and apart those whose term has
// already ended without an extension. Filters by department and degree; prints on A4 with the college heading and
// exports to Excel.
var ReportFilter = { dept: '', degree: '', months: 3 };
Views.report = async function (el) {
  // The office picks the period (1 to 12 months, 3 by default) before the list is shown.
  var F = ReportFilter, MONTHS = Number(F.months) || 3, rows = await App.loadRows(), today = App.today(), L = App.boot.lists;
  var within = MONTHS === 2 ? 'شهرين' : UI.months(MONTHS);
  var plain = function (iso) { if (!iso) return ''; var p = String(iso).slice(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; };
  var extText = function (t) { return t.extMonths ? UI.months(t.extMonths) : 'بلا تمديد'; };
  var gone = function (t) { var d = UI.days(t.currentEnd, today); return 'انتهت منذ ' + (d === 1 ? 'يوم واحد' : d === 2 ? 'يومين' : d <= 10 ? d + ' أيام' : d + ' يوماً'); };
  el.innerHTML =
    '<div class="print-head"><img src="img/csm-logo.jpg" alt=""><div><b>جامعة الموصل — كلية علوم الحاسوب والرياضيات</b><span>شعبة الدراسات العليا</span></div></div>' +
    '<div class="ph"><div><h1>تقرير الطلبة الذين بقي لهم ' + UI.months(MONTHS) + ' فأقل</h1><p class="sub" id="r-sub"></p></div>' +
    '<div class="row no-print"><button class="btn" id="r-print">' + Icon('printer', 17) + 'طباعة</button><button class="btn pri" id="r-xlsx">' + Icon('download', 17) + 'تصدير Excel</button></div></div>' +
    '<div class="tbar tbar-solo no-print"><label class="r-months">المدة <select id="r-months" aria-label="عدد الأشهر">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return '<option value="' + m + '"' + (m === MONTHS ? ' selected' : '') + '>' + UI.months(m) + ' فأقل</option>'; }).join('') + '</select></label>' +
    '<select id="r-dept" aria-label="القسم">' + UI.options(L.dept, F.dept, 'كل الأقسام') + '</select>' +
    '<select id="r-degree" aria-label="الشهادة">' + UI.options(L.degree, F.degree, 'كل الشهادات') + '</select></div>' +
    '<div id="r-body"></div>';
  var current = { soon: [], ended: [] };
  function table(list, endedPart) {
    return '<div class="scroll"><table class="rep"><thead><tr><th>ت</th><th>اسم الطالب</th><th>القسم</th><th>الشهادة</th><th>الحالة</th><th>تاريخ المباشرة</th><th>تاريخ الانتهاء</th><th>' +
      (endedPart ? 'منذ الانتهاء' : 'المتبقي') + '</th><th>التمديدات</th></tr></thead><tbody>' +
      list.map(function (r, i) { var s = r.student, t = r.timeline;
        return '<tr class="click" data-id="' + UI.esc(s.id) + '" tabindex="0"><td class="num">' + (i + 1) + '</td><td><span class="name">' + UI.esc(s.name) + '</span></td><td>' + UI.esc(s.dept) +
          '</td><td>' + UI.esc(s.degree) + '</td><td>' + UI.esc(s.status) + '</td><td class="num">' + UI.fmt(s.start_date) + '</td><td class="num">' + UI.fmt(t.currentEnd) + '</td><td>' +
          (endedPart ? '<span class="rem c-expired">' + gone(t) + '</span>' : UI.remHtml(t, s)) + '</td><td>' + extText(t) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  function draw() {
    var pick = rows.filter(function (r) { var s = r.student; return (!F.dept || s.dept === F.dept) && (!F.degree || s.degree === F.degree); });
    current = nearEndReport(pick, today, MONTHS);
    var n = current.soon.length + current.ended.length;
    document.getElementById('r-sub').innerHTML = 'حتى تاريخ <span class="num">' + UI.fmt(today) + '</span>' + (F.dept ? '، قسم ' + UI.esc(F.dept) : '') + (F.degree ? '، ' + UI.esc(F.degree) : '') +
      ' — العدد: <span class="num">' + n + '</span>';
    document.getElementById('r-body').innerHTML = !n ? '<section class="panel"><p class="empty" style="margin:0">' + Icon('check', 18) + 'لا يوجد طلبة تنتهي مدتهم خلال ' + within + '.</p></section>' :
      (current.soon.length ? '<section class="tbl rep-part"><div class="tbar"><h2 class="rep-h">تنتهي مدتهم خلال ' + within + ' <span class="cnt hot">' + current.soon.length + '</span></h2></div>' + table(current.soon, false) + '</section>' : '') +
      (current.ended.length ? '<section class="tbl rep-part"><div class="tbar"><h2 class="rep-h">انتهت مدتهم بلا تمديد <span class="cnt">' + current.ended.length + '</span></h2></div>' + table(current.ended, true) + '</section>' : '');
  }
  var body = document.getElementById('r-body');
  body.addEventListener('click', function (e) { var tr = e.target.closest('tr[data-id]'); if (tr) App.go('student-' + tr.dataset.id); });
  body.addEventListener('keydown', function (e) { var tr = e.target.closest('tr[data-id]'); if (tr && e.key === 'Enter') App.go('student-' + tr.dataset.id); });
  document.getElementById('r-months').onchange = function (e) { F.months = Number(e.target.value); Views.report(el); };
  document.getElementById('r-dept').onchange = function (e) { F.dept = e.target.value; draw(); };
  document.getElementById('r-degree').onchange = function (e) { F.degree = e.target.value; draw(); };
  document.getElementById('r-print').onclick = function () { window.print(); };
  document.getElementById('r-xlsx').onclick = async function () {
    var head = ['ت', 'اسم الطالب', 'القسم', 'الشهادة', 'الحالة', 'تاريخ المباشرة', 'تاريخ الانتهاء', 'المتبقي', 'التمديدات'];
    var line = function (r, i, endedPart) { var s = r.student, t = r.timeline;
      return [i + 1, s.name, s.dept, s.degree, s.status, plain(s.start_date), plain(t.currentEnd), endedPart ? gone(t) : UI.remaining(t, s), extText(t)]; };
    var aoa = [['تقرير الطلبة الذين بقي لهم ' + UI.months(MONTHS) + ' فأقل — حتى تاريخ ' + plain(today)], []];
    if (current.soon.length) { aoa.push(['تنتهي مدتهم خلال ' + within], head); current.soon.forEach(function (r, i) { aoa.push(line(r, i, false)); }); aoa.push([]); }
    if (current.ended.length) { aoa.push(['انتهت مدتهم بلا تمديد'], head); current.ended.forEach(function (r, i) { aoa.push(line(r, i, true)); }); }
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [6, 30, 22, 12, 18, 14, 14, 22, 14].map(function (w) { return { wch: w }; });
    var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'نهايات المدد');
    wb.Workbook = { Views: [{ RTL: true }] };
    var buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    try { await UI.saveFile('تقرير ' + UI.months(MONTHS) + ' فأقل ' + plain(today).split('/').join('-') + '.xlsx', new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); UI.toast('صُدّر التقرير إلى Excel'); }
    catch (x) { UI.toast(x.message, true); }
  };
  draw();
};
