var StudentFilter = { q: '', dept: '', degree: '', status: '', color: '', sort: 'end' };
Views.students = async function (el) {
  var rows = await App.loadRows(true), F = StudentFilter, L = App.boot.lists, today = App.today();
  var statuses = ['مرحلة الكورسات', 'الامتحان الشامل', 'مرحلة البحث', 'عائد بالاستمرارية', 'مؤجل', 'ناقش', 'خريج', 'مرقّن قيده', 'منسحب', 'منقول'];
  var colors = [['red', 'أقل من 3 أشهر'], ['yellow', '3–6 أشهر'], ['green', 'أكثر من 6 أشهر'], ['expired', 'انتهت'], ['incomplete', 'بيانات ناقصة']];
  el.innerHTML = '<div class="ph"><div><h1>الطلبة</h1><p class="sub" id="st-count"></p></div><a class="btn pri" href="#add">' + Icon('plus', 17) + 'إضافة طالب</a></div>' +
    '<div class="panel" style="margin-bottom:16px;padding:16px"><div class="form">' +
    '<label class="f">بحث بالاسم<input id="f-q" type="search" placeholder="اكتب جزءاً من الاسم" value="' + UI.esc(F.q) + '"></label>' +
    '<label class="f">القسم<select id="f-dept">' + UI.options(L.dept, F.dept, 'كل الأقسام') + '</select></label>' +
    '<label class="f">الشهادة<select id="f-degree">' + UI.options(L.degree, F.degree, 'كل الشهادات') + '</select></label>' +
    '<label class="f">الحالة<select id="f-status">' + UI.options(statuses, F.status, 'كل الحالات') + '</select></label>' +
    '<label class="f">المدة<select id="f-color"><option value="">الكل</option>' + colors.map(function (c) { return '<option value="' + c[0] + '"' + (F.color === c[0] ? ' selected' : '') + '>' + c[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="f">الترتيب<select id="f-sort"><option value="end">الأقرب انتهاءً أولاً</option><option value="name"' + (F.sort === 'name' ? ' selected' : '') + '>الاسم</option><option value="id"' + (F.sort === 'id' ? ' selected' : '') + '>الرقم</option></select></label>' +
    '</div></div><div class="tbl scroll"><table class="cards"><thead><tr><th>الاسم</th><th>القسم</th><th>الشهادة</th><th>الحالة</th><th style="width:22%">المدة</th><th>المتبقي</th><th>تنتهي في</th></tr></thead><tbody id="st-body"></tbody></table></div>';
  function draw() {
    var list = rows.filter(function (r) {
      var s = r.student;
      return (!F.q || matchesSearch(s.name, F.q)) && (!F.dept || s.dept === F.dept) && (!F.degree || s.degree === F.degree) && (!F.status || s.status === F.status) &&
        (!F.color || (F.color === 'incomplete' ? s.incomplete === 'نعم' : r.timeline.color === F.color));
    });
    var rank = { expired: 0, red: 1, yellow: 2, green: 3, paused: 4, none: 5 };
    list.sort(function (a, b) {
      if (F.sort === 'name') return a.student.name.localeCompare(b.student.name, 'ar');
      if (F.sort === 'id') return a.student.id < b.student.id ? -1 : 1;
      return (rank[a.timeline.color] - rank[b.timeline.color]) || String(a.timeline.currentEnd).localeCompare(String(b.timeline.currentEnd));
    });
    document.getElementById('st-count').textContent = list.length + ' من ' + rows.length + ' طالباً';
    document.getElementById('st-body').innerHTML = list.length ? list.map(function (r) {
      var s = r.student, t = r.timeline;
      return '<tr class="click" data-id="' + UI.esc(s.id) + '" tabindex="0"><td><span class="name">' + UI.esc(s.name) + '</span>' + (s.incomplete === 'نعم' ? ' <span class="pill warn">ناقص</span>' : '') +
        '<br><small class="muted"><span class="num">' + UI.esc(s.id) + '</span><span class="om">، ' + UI.esc(s.dept + '، ' + s.degree) + '</span></small></td><td class="hm">' + UI.esc(s.dept) + '</td><td class="hm">' + UI.esc(s.degree) + '</td><td>' + UI.pill(s.status) + '</td>' +
        '<td>' + UI.bar(t, s, today) + '</td><td>' + UI.remHtml(t, s) + '</td><td class="num hm">' + UI.fmt(t.currentEnd) + '</td></tr>'; }).join('')
      : '<tr><td colspan="7" class="empty">لا يوجد طلبة بهذه الشروط</td></tr>';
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
