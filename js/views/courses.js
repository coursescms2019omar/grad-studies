// Bulk entry of course results: both courses arrive together on paper after course 2.
var CourseFilter = { dept: '', degree: '' };
Views.courses = async function (el) {
  var rows = await App.loadRows(true), L = App.boot.lists, F = CourseFilter;
  el.innerHTML = '<div class="ph"><div><h1>إدخال نتائج الكورسات</h1><p class="sub">تصل نتيجة الكورسين معاً بعد الكورس الثاني. الدور الثاني مرة واحدة في نهاية السنة وللمكملين فقط.</p></div></div>' +
    '<div class="panel" style="margin-bottom:16px;padding:16px"><div class="form"><label class="f">القسم<select id="c-dept">' + UI.options(L.dept, F.dept, 'كل الأقسام') + '</select></label>' +
    '<label class="f">الشهادة<select id="c-degree">' + UI.options(L.degree, F.degree, 'كل الشهادات') + '</select></label></div></div>' +
    '<div class="tbl scroll"><table class="stack"><thead><tr><th>الطالب</th><th>المحاولة</th><th>الكورس الأول</th><th>الكورس الثاني</th><th>الدور الثاني</th></tr></thead><tbody id="c-body"></tbody></table></div>' +
    '<div class="row" style="margin-top:14px"><button class="btn pri" id="c-save">' + Icon('check', 17) + 'حفظ النتائج المعدّلة</button><span class="muted" id="c-info"></span></div>';
  var data = {};
  async function draw() {
    var list = rows.filter(function (r) { var s = r.student;
      return ['مرحلة الكورسات', 'عائد بالاستمرارية'].indexOf(s.status) >= 0 && (!F.dept || s.dept === F.dept) && (!F.degree || s.degree === F.degree); });
    list.sort(function (a, b) { return a.student.name.localeCompare(b.student.name, 'ar'); });
    var full = await Promise.all(list.map(function (r) { return Api.call('getStudent', { id: r.student.id }); }));
    data = {};
    document.getElementById('c-body').innerHTML = full.length ? full.map(function (g) {
      var s = g.student, att = nextCourseAttempt(s, g.courses), old = g.courses.filter(function (c) { return Number(c.attempt) === att; })[0] || {};
      data[s.id] = { attempt: att, orig: [old.course1 || '', old.course2 || '', old.round2 || ''] };
      var sel = function (n, v) { return '<select data-id="' + UI.esc(s.id) + '" data-k="' + n + '" aria-label="' + n + '">' + UI.options(['ناجح', 'مكمل', 'راسب'], v, '—') + '</select>'; };
      return '<tr><td data-l="الطالب"><span class="name">' + UI.esc(s.name) + '</span><br><small class="muted">' + UI.esc(s.dept + '، ' + s.degree) + '</small></td><td data-l="المحاولة">' + att +
        (s.continuity === 'نعم' ? ' <span class="pill warn">استمرارية</span>' : '') + '</td><td data-l="الكورس الأول">' + sel('course1', old.course1) + '</td><td data-l="الكورس الثاني">' + sel('course2', old.course2) +
        '</td><td data-l="الدور الثاني">' + sel('round2', old.round2) + '</td></tr>'; }).join('') : '<tr><td colspan="5" class="empty">لا يوجد طلبة في مرحلة الكورسات بهذه الشروط</td></tr>';
    sync();
  }
  function sync() {
    var changed = 0;
    Object.keys(data).forEach(function (id) {
      var get = function (k) { return el.querySelector('select[data-id="' + id + '"][data-k="' + k + '"]').value; };
      var c1 = get('course1'), c2 = get('course2'), r2 = el.querySelector('select[data-id="' + id + '"][data-k="round2"]');
      r2.disabled = !(c1 === 'مكمل' || c2 === 'مكمل'); if (r2.disabled) r2.value = '';
      if ([c1, c2, r2.value].join('|') !== data[id].orig.join('|')) changed++;
    });
    document.getElementById('c-info').textContent = changed ? changed + ' طالباً بنتائج جديدة' : 'لا تغييرات بعد';
  }
  el.querySelector('#c-body').addEventListener('change', sync);
  document.getElementById('c-dept').onchange = function (e) { F.dept = e.target.value; draw(); };
  document.getElementById('c-degree').onchange = function (e) { F.degree = e.target.value; draw(); };
  document.getElementById('c-save').onclick = async function () {
    var items = [], missing = 0;
    Object.keys(data).forEach(function (id) {
      var get = function (k) { return el.querySelector('select[data-id="' + id + '"][data-k="' + k + '"]').value; };
      var it = { student_id: id, attempt: data[id].attempt, course1: get('course1'), course2: get('course2'), round2: get('round2') };
      if ([it.course1, it.course2, it.round2].join('|') === data[id].orig.join('|')) return;
      if (!it.course1 || !it.course2) { missing++; return; }
      items.push(it);
    });
    if (missing) return UI.toast(missing + ' طالباً ينقصه أحد الكورسين', true);
    if (!items.length) return UI.toast('لا تغييرات للحفظ');
    try { await Api.call('saveCourses', { items: items }); UI.toast('حُفظت نتائج ' + items.length + ' طالباً'); rows = await App.loadRows(true); draw(); }
    catch (e) { UI.toast(e.message, true); }
  };
  draw();
};
