var StudentFilter = { q: '', dept: '', degree: '', status: '', color: '', sort: 'end' };
// The student register: one table card with its filters in the toolbar, like the ministry system's lists.
Views.students = async function (el) {
  var rows = await App.loadRows(), F = StudentFilter, L = App.boot.lists, today = App.today();
  var statuses = ['مرحلة الكورسات', 'الامتحان الشامل', 'مرحلة البحث', 'عائد بالاستمرارية', 'مؤجل', 'ناقش', 'خريج', 'مرقّن قيده', 'منسحب', 'منقول'];
  var colors = [['red', 'أقل من 3 أشهر'], ['yellow', 'من 3 إلى 6 أشهر'], ['green', 'أكثر من 6 أشهر'], ['expired', 'انتهت'], ['incomplete', 'بيانات ناقصة']];
  el.innerHTML = '<div class="ph"><div><h1>الطلبة</h1><p class="sub" id="st-count"></p></div><a class="btn pri" href="#add">' + Icon('plus', 17) + 'إضافة طالب</a></div>' +
    '<section class="tbl"><div class="tbar">' +
    '<label class="search">' + Icon('search', 17) + '<input id="f-q" type="search" placeholder="بحث بالاسم" aria-label="بحث بالاسم" value="' + UI.esc(F.q) + '"></label>' +
    '<select id="f-dept" aria-label="القسم">' + UI.options(L.dept, F.dept, 'كل الأقسام') + '</select>' +
    '<select id="f-degree" aria-label="الشهادة">' + UI.options(L.degree, F.degree, 'كل الشهادات') + '</select>' +
    '<select id="f-status" aria-label="الحالة">' + UI.options(statuses, F.status, 'كل الحالات') + '</select>' +
    '<select id="f-color" aria-label="المدة"><option value="">كل المدد</option>' + colors.map(function (c) { return '<option value="' + c[0] + '"' + (F.color === c[0] ? ' selected' : '') + '>' + c[1] + '</option>'; }).join('') + '</select>' +
    '<select id="f-sort" aria-label="الترتيب"><option value="end">الأقرب انتهاءً أولاً</option><option value="name"' + (F.sort === 'name' ? ' selected' : '') + '>حسب الاسم</option></select>' +
    '</div>' +
    '<div class="scroll"><table class="cards reg"><thead><tr><th>اسم الطالب</th><th>القسم</th><th>الشهادة</th><th>الحالة</th><th style="width:24%">المدة</th><th>المتبقي</th><th>تنتهي في</th></tr></thead><tbody id="st-body"></tbody></table></div></section>';
  function draw() {
    var list = rows.filter(function (r) {
      var s = r.student;
      return (!F.q || matchesSearch(s.name, F.q)) && (!F.dept || s.dept === F.dept) && (!F.degree || s.degree === F.degree) && (!F.status || s.status === F.status) &&
        (!F.color || (F.color === 'incomplete' ? s.incomplete === 'نعم' : r.timeline.color === F.color));
    });
    var rank = { expired: 0, red: 1, yellow: 2, green: 3, paused: 4, none: 5 };
    list.sort(function (a, b) {
      if (F.sort === 'name') return a.student.name.localeCompare(b.student.name, 'ar');
      return (rank[a.timeline.color] - rank[b.timeline.color]) || String(a.timeline.currentEnd).localeCompare(String(b.timeline.currentEnd));
    });
    document.getElementById('st-count').innerHTML = 'عدد الطلبة: <b class="num">' + list.length + '</b>' + (list.length !== rows.length ? ' من ' + rows.length : '');
    document.getElementById('st-body').innerHTML = list.map(function (r) {
      var s = r.student, t = r.timeline;
      return '<tr class="click" data-id="' + UI.esc(s.id) + '" tabindex="0"><td><span class="name">' + UI.esc(s.name) + '</span>' + (s.incomplete === 'نعم' ? ' <span class="pill warn">ناقص</span>' : '') +
        '<small class="muted om"><br>' + UI.esc(s.dept + '، ' + s.degree) + '</small></td><td class="hm">' + UI.esc(s.dept) + '</td><td class="hm">' + UI.esc(s.degree) + '</td><td>' + UI.pill(s.status) + (pendingFailDecision(s, App.db.events.filter(function (e) { return e.student_id === s.id; })) ? ' <span class="pill bad">بانتظار القرار</span>' : '') + '</td>' +
        '<td>' + UI.bar(t, s, today) + '</td><td>' + UI.remHtml(t, s) + '</td><td class="num hm">' + UI.fmt(t.currentEnd) + '</td></tr>'; }).join('');
  }
  [['q', 'input'], ['dept', 'change'], ['degree', 'change'], ['status', 'change'], ['color', 'change'], ['sort', 'change']].forEach(function (x) {
    document.getElementById('f-' + x[0]).addEventListener(x[1], function (e) { F[x[0]] = e.target.value; draw(); });
  });
  var body = document.getElementById('st-body');
  body.addEventListener('click', function (e) { var tr = e.target.closest('tr[data-id]'); if (tr) App.go('student-' + tr.dataset.id); });
  body.addEventListener('keydown', function (e) { var tr = e.target.closest('tr[data-id]'); if (tr && e.key === 'Enter') App.go('student-' + tr.dataset.id); });
  draw();
  document.getElementById('f-q').focus();
};
