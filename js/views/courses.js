// Course results for the students in the courses stage, saved one student at a time with the button on the row.
// Both courses are entered together at the end of the second course (ناجح or مكمل); the second round (ناجح or راسب)
// opens for a resit. Failing the second round takes the office to the student page to decide: ترقين or a return.
var CourseFilter = { dept: '', degree: '', q: '' };
Views.courses = async function (el) {
  var sheet = await Api.call('courseSheet'), L = App.boot.lists, F = CourseFilter;
  el.innerHTML = '<div class="ph"><div><h1>إدخال نتائج الكورسات</h1></div></div>' +
    '<section class="tbl"><div class="tbar">' +
    '<label class="search">' + Icon('search', 17) + '<input id="c-q" type="search" placeholder="بحث بالاسم" aria-label="بحث بالاسم" value="' + UI.esc(F.q) + '"></label>' +
    '<select id="c-dept" aria-label="القسم">' + UI.options(L.dept, F.dept, 'كل الأقسام') + '</select>' +
    '<select id="c-degree" aria-label="الشهادة">' + UI.options(L.degree, F.degree, 'كل الشهادات') + '</select>' +
    '<span class="count" id="c-count"></span></div>' +
    '<div class="scroll"><table class="stack res"><thead><tr><th>اسم الطالب</th><th>المحاولة</th><th>الكورس الأول</th><th>الكورس الثاني</th><th>الدور الثاني</th><th>حفظ</th></tr></thead>' +
    '<tbody id="c-body"></tbody></table><p class="muted c-none" id="c-none" hidden>لا يوجد طالب بهذا الاسم في القائمة</p></div></section>';
  var data = {};
  var pick = function (id, k) { return el.querySelector('select[data-id="' + id + '"][data-k="' + k + '"]'); };
  var btn = function (id) { return el.querySelector('button[data-save="' + id + '"]'); };
  var vals = function (id) { return [pick(id, 'course1').value, pick(id, 'course2').value, pick(id, 'round2').value]; };
  function draw() {
    var list = sheet.filter(function (r) { var s = r.student; return (!F.dept || s.dept === F.dept) && (!F.degree || s.degree === F.degree); });
    list.sort(function (a, b) { return a.student.name.localeCompare(b.student.name, 'ar'); });
    data = {};
    document.getElementById('c-body').innerHTML = list.map(function (g) {
      var s = g.student, old = g.current, id = UI.esc(s.id);
      data[s.id] = { attempt: g.attempt, orig: [old.course1 || '', old.course2 || '', old.round2 || ''], name: s.name };
      var sel = function (n, label, v) { return '<select data-id="' + id + '" data-k="' + n + '" aria-label="' + label + ' — ' + UI.esc(s.name) + '">' + UI.options(n === 'round2' ? ['ناجح', 'راسب'] : ['ناجح', 'مكمل'], v, '—') + '</select>'; };
      return '<tr data-row="' + id + '"><td data-l="الطالب"><span class="name">' + UI.esc(s.name) + '</span><small class="who2">' + UI.esc(s.dept + '، ' + s.degree) + '</small></td>' +
        '<td data-l="المحاولة" class="num">' + g.attempt + (s.continuity === 'نعم' ? ' <span class="pill warn">استمرارية</span>' : '') + '</td>' +
        '<td data-l="الكورس الأول">' + sel('course1', 'الكورس الأول', old.course1) + '</td><td data-l="الكورس الثاني">' + sel('course2', 'الكورس الثاني', old.course2) + '</td>' +
        '<td data-l="الدور الثاني">' + sel('round2', 'الدور الثاني', old.round2) + '</td>' +
        '<td data-l="حفظ"><button type="button" class="btn sm pri" data-save="' + id + '" disabled aria-label="حفظ نتيجة ' + UI.esc(s.name) + '">حفظ</button></td></tr>'; }).join('');
    Object.keys(data).forEach(syncRow); find();
  }
  // The name search hides rows instead of drawing the table again, so choices not saved yet stay in place.
  function find() {
    var n = 0;
    el.querySelectorAll('#c-body tr[data-row]').forEach(function (tr) { tr.hidden = !!F.q && !matchesSearch(data[tr.dataset.row].name, F.q); if (!tr.hidden) n++; });
    document.getElementById('c-count').innerHTML = 'عدد الطلبة: <span class="num">' + n + '</span>';
    document.getElementById('c-none').hidden = !(F.q && !n);
  }
  function syncRow(id) {
    var c1 = pick(id, 'course1'), c2 = pick(id, 'course2'), r2 = pick(id, 'round2');
    r2.disabled = !(c1.value && c2.value && (c1.value === 'مكمل' || c2.value === 'مكمل')); if (r2.disabled) r2.value = '';
    var b = btn(id); if (b.dataset.done) return;
    b.disabled = !(c1.value && c2.value) || vals(id).join('|') === data[id].orig.join('|');
  }
  var body = el.querySelector('#c-body');
  body.addEventListener('change', function (e) {
    var id = e.target.dataset.id; if (!id) return;
    var b = btn(id); delete b.dataset.done; b.textContent = 'حفظ'; b.classList.remove('saved'); syncRow(id);
  });
  body.addEventListener('click', async function (e) {
    var b = e.target.closest('button[data-save]'); if (!b || b.disabled) return;
    var id = b.dataset.save, v = vals(id);
    try { await Api.call('saveCourses', { items: [{ student_id: id, attempt: data[id].attempt, course1: v[0], course2: v[1], round2: v[2] }] }); }
    catch (x) { return UI.toast(x.message, true); }
    data[id].orig = v; b.disabled = true; b.dataset.done = '1'; b.classList.add('saved'); b.innerHTML = Icon('check', 15) + 'حُفظ';
    // Both courses passed (or the second round): the student moves on to the next stage and leaves this sheet.
    var now = App.readLocal('getStudent', { id: id }).student.status;
    if (now === 'مرقّن قيده') { UI.toast('رسب ' + data[id].name + ' في الدور الثاني: اختر في صفحته ترقين القيد أو العودة بالاستمرارية'); return App.go('student-' + id); }
    if (now !== 'مرحلة الكورسات' && now !== 'عائد بالاستمرارية') {
      var tr = el.querySelector('tr[data-row="' + id + '"]');
      tr.querySelectorAll('select').forEach(function (s) { s.disabled = true; });
      tr.lastElementChild.innerHTML = UI.pill(now);
    }
  });
  document.getElementById('c-dept').onchange = function (e) { F.dept = e.target.value; sheet = App.readLocal('courseSheet', {}); draw(); };
  document.getElementById('c-degree').onchange = function (e) { F.degree = e.target.value; sheet = App.readLocal('courseSheet', {}); draw(); };
  document.getElementById('c-q').oninput = function (e) { F.q = e.target.value; find(); };
  draw();
};
