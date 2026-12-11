var IRAQI_MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
// Home: a twelve-month calendar from this month on; inside each month, the students whose term ends in it.
// Students whose term has already ended without an extension sit on one line above the calendar.
// A month shows up to ten students on one line each; a busier month opens its full list in a dialog.
Views.home = async function (el) {
  var rows = await App.loadRows(), today = App.today();
  var tracked = rows.filter(function (r) { return TRACKED_STATUSES.indexOf(r.student.status) >= 0; });
  var y = +today.slice(0, 4), m = +today.slice(5, 7), months = [], gone = [];
  for (var i = 0; i < 12; i++) {
    var mm = (m - 1 + i) % 12, yy = y + Math.floor((m - 1 + i) / 12);
    months.push({ key: yy + '-' + String(mm + 1).padStart(2, '0'), num: mm + 1, name: IRAQI_MONTHS[mm], year: yy, items: [], now: i === 0 });
  }
  tracked.forEach(function (r) {
    var e = r.timeline.currentEnd; if (!e) return;
    if (r.timeline.color === 'expired') { gone.push(r); return; }
    var mo = months.filter(function (x) { return x.key === e.slice(0, 7); })[0];
    if (mo) mo.items.push(r);
  });
  var byEnd = function (a, b) { return String(a.timeline.currentEnd).localeCompare(String(b.timeline.currentEnd)); };
  months.forEach(function (x) { x.items.sort(byEnd); }); gone.sort(byEnd);
  var SHOW = 10;
  // The first three parts of the name, keeping «عبد الله» and the like together.
  var short = function (n) {
    var w = String(n).split(/\s+/), out = [];
    for (var i = 0; i < w.length && out.length < 3; i++) out.push(/^(عبد|عبدال|أبو|ابو)$/.test(w[i]) && w[i + 1] ? w[i] + ' ' + w[++i] : w[i]);
    return out.join(' ');
  };
  var link = function (s) { return '#student-' + encodeURIComponent(s.id); };
  var first = months[0], lastM = months[11];

  el.innerHTML = '<div class="ph"><div><h1>نهايات المدد</h1><p class="sub">من ' + first.name + ' ' + first.year + ' إلى ' + lastM.name + ' ' + lastM.year + '</p></div></div>' +
    (gone.length ? '<div class="gone-line" role="note"><b>انتهت مدتهم بلا تمديد</b><span class="cnt hot">' + gone.length + '</span>' +
      gone.map(function (r) { return '<a href="' + link(r.student) + '">' + UI.esc(short(r.student.name)) + '<small class="num">' + UI.fmt(r.timeline.currentEnd) + '</small></a>'; }).join('') + '</div>' : '') +
    '<div class="cal">' + months.map(function (x) {
      return '<section class="cal-m' + (x.now ? ' now' : '') + (x.items.length ? ' has' : '') + '" aria-label="' + x.name + ' ' + x.year + (x.now ? '، الشهر الحالي' : '') + '"' + (x.now ? ' title="الشهر الحالي"' : '') + '>' +
        '<header><b><span class="mno num" data-m="' + x.num + '" aria-hidden="true">' + x.num + '</span>' + x.name + '<small class="num">' + x.year + '</small></b><span class="n' + (x.items.some(function (r) { return r.timeline.color === 'red'; }) ? ' hot' : '') +
        '" title="عدد الطلبة">' + x.items.length + '</span></header>' +
        '<div class="list">' + (x.items.length ? x.items.slice(0, SHOW).map(function (r) { var s = r.student;
          return '<a class="row1 c-' + r.timeline.color + '" href="' + link(s) + '" title="' + UI.esc(s.name + ' — ' + s.degree + '، ' + s.dept) + '"><span>' + UI.esc(short(s.name)) + '</span>' +
            '<span class="num">' + UI.fmt(r.timeline.currentEnd) + '</span></a>'; }).join('') +
          (x.items.length > SHOW ? '<button type="button" class="cal-more" data-m="' + x.key + '">عرض الكل (' + x.items.length + ')</button>' : '')
          : '<span class="none">لا يوجد</span>') + '</div></section>'; }).join('') + '</div>' +
    '<div class="cal-foot"><div class="legend"><span><i style="background:var(--bad-fill)"></i>أقل من 3 أشهر</span><span><i style="background:var(--warn-fill)"></i>من 3 إلى 6 أشهر</span>' +
    '<span><i style="background:var(--ok-fill)"></i>أكثر من 6 أشهر</span></div><span class="small">اضغط على اسم الطالب لفتح صفحته</span></div>';
  // The whole month in a dialog: name, department, degree, end date, time left; a name opens the student page.
  el.querySelector('.cal').addEventListener('click', function (e) {
    var b = e.target.closest('.cal-more'); if (!b) return;
    var x = months.filter(function (mo) { return mo.key === b.dataset.m; })[0];
    var f = UI.modal('تنتهي مدتهم في ' + x.name + ' ' + x.year + ' (' + x.items.length + ')',
      '<div class="tbl scroll" style="box-shadow:none"><table class="mlist"><thead><tr><th>اسم الطالب</th><th>القسم</th><th>الشهادة</th><th>تنتهي في</th><th>المتبقي</th></tr></thead><tbody>' +
      x.items.map(function (r) { var s = r.student;
        return '<tr class="click" data-id="' + UI.esc(s.id) + '" tabindex="0"><td><span class="dot c-' + r.timeline.color + '"></span><span class="name">' + UI.esc(s.name) + '</span></td><td>' + UI.esc(s.dept) +
          '</td><td>' + UI.esc(s.degree) + '</td><td class="num">' + UI.fmt(r.timeline.currentEnd) + '</td><td>' + UI.remHtml(r.timeline, s) + '</td></tr>'; }).join('') +
      '</tbody></table></div>', [{ label: 'إغلاق' }]);
    f.classList.add('wide');
    var open = function (tr) { if (tr) App.go('student-' + tr.dataset.id); };
    f.querySelector('tbody').addEventListener('click', function (ev) { open(ev.target.closest('tr[data-id]')); });
    f.querySelector('tbody').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); open(ev.target.closest('tr[data-id]')); } });
  });
};
