// Course results for the students in the courses stage. Course 1 can be saved on its own and course 2 added later;
// the second round opens once both courses are in and one of them is «مكمل».
var CourseFilter = { dept: '', degree: '' };
Views.courses = async function (el) {
  var sheet = await Api.call('courseSheet'), L = App.boot.lists, F = CourseFilter;
  el.innerHTML = '<div class="ph"><div><h1>إدخال نتائج الكورسات</h1></div></div>' +
    '<section class="tbl"><div class="tbar">' +
    '<select id="c-dept" aria-label="القسم">' + UI.options(L.dept, F.dept, 'كل الأقسام') + '</select>' +
    '<select id="c-degree" aria-label="الشهادة">' + UI.options(L.degree, F.degree, 'كل الشهادات') + '</select>' +
    '<span class="count" id="c-count"></span></div>' +
    '<div class="scroll"><table class="stack res"><thead><tr><th>اسم الطالب</th><th>القسم</th><th>الشهادة</th><th>المحاولة</th><th>الكورس الأول</th><th>الكورس الثاني</th><th>الدور الثاني</th></tr></thead><tbody id="c-body"></tbody></table></div></section>' +
    '<div class="row" style="margin-top:14px"><button class="btn pri" id="c-save">' + Icon('check', 17) + 'حفظ النتائج</button><span class="muted" id="c-info"></span></div>';
  var data = {};
  var pick = function (id, k) { return el.querySelector('select[data-id="' + id + '"][data-k="' + k + '"]'); };
  function draw() {
    var list = sheet.filter(function (r) { var s = r.student; return (!F.dept || s.dept === F.dept) && (!F.degree || s.degree === F.degree); });
    list.sort(function (a, b) { return a.student.name.localeCompare(b.student.name, 'ar'); });
    data = {};
    document.getElementById('c-count').innerHTML = 'عدد الطلبة: <b class="num">' + list.length + '</b>';
    document.getElementById('c-body').innerHTML = list.map(function (g) {
      var s = g.student, old = g.current;
      data[s.id] = { attempt: g.attempt, orig: [old.course1 || '', old.course2 || '', old.round2 || ''] };
      var sel = function (n, label, v) { return '<select data-id="' + UI.esc(s.id) + '" data-k="' + n + '" aria-label="' + label + ' — ' + UI.esc(s.name) + '">' + UI.options(['ناجح', 'مكمل', 'راسب'], v, '—') + '</select>'; };
      return '<tr><td data-l="الطالب"><span class="name">' + UI.esc(s.name) + '</span></td><td data-l="القسم">' + UI.esc(s.dept) + '</td><td data-l="الشهادة">' + UI.esc(s.degree) + '</td>' +
        '<td data-l="المحاولة" class="num">' + g.attempt + (s.continuity === 'نعم' ? ' <span class="pill warn">استمرارية</span>' : '') + '</td>' +
        '<td data-l="الكورس الأول">' + sel('course1', 'الكورس الأول', old.course1) + '</td><td data-l="الكورس الثاني">' + sel('course2', 'الكورس الثاني', old.course2) + '</td>' +
        '<td data-l="الدور الثاني">' + sel('round2', 'الدور الثاني', old.round2) + '</td></tr>'; }).join('');
    sync();
  }
  function sync() {
    var changed = 0;
    Object.keys(data).forEach(function (id) {
      var c1 = pick(id, 'course1'), c2 = pick(id, 'course2'), r2 = pick(id, 'round2');
      c2.disabled = !c1.value; if (c2.disabled) c2.value = '';
      r2.disabled = !(c1.value && c2.value && (c1.value === 'مكمل' || c2.value === 'مكمل')); if (r2.disabled) r2.value = '';
      if ([c1.value, c2.value, r2.value].join('|') !== data[id].orig.join('|')) changed++;
    });
    document.getElementById('c-info').textContent = changed ? 'نتائج جديدة لـ ' + changed + ' من الطلبة' : '';
  }
  el.querySelector('#c-body').addEventListener('change', sync);
  document.getElementById('c-dept').onchange = function (e) { F.dept = e.target.value; draw(); };
  document.getElementById('c-degree').onchange = function (e) { F.degree = e.target.value; draw(); };
  document.getElementById('c-save').onclick = async function () {
    var items = [];
    Object.keys(data).forEach(function (id) {
      var it = { student_id: id, attempt: data[id].attempt, course1: pick(id, 'course1').value, course2: pick(id, 'course2').value, round2: pick(id, 'round2').value };
      if (it.course1 && [it.course1, it.course2, it.round2].join('|') !== data[id].orig.join('|')) items.push(it);
    });
    if (!items.length) return UI.toast('لا توجد نتائج جديدة للحفظ');
    var b = this; b.disabled = true;
    try { await Api.call('saveCourses', { items: items }); UI.toast('حُفظت نتائج ' + items.length + ' من الطلبة'); App.rows = null; sheet = await Api.call('courseSheet'); draw(); }
    catch (e) { UI.toast(e.message, true); }
    finally { b.disabled = false; }
  };
  draw();
};
