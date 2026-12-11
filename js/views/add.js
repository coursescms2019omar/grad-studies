// Add one student: the same groups as the student page (personal, study, job), larger labels, a red star on the
// fields a new student cannot be saved without, and the end of the term shown as soon as the start date is in.
Views.add = async function (el) {
  var L = App.boot.lists, T = function (k) { return App.title('students', k); };
  var req = ['name', 'gender', 'mother', 'dept', 'degree', 'start_date'];
  var star = function (k) { return req.indexOf(k) >= 0 ? '<span class="req" aria-hidden="true">*</span>' : ''; };
  var lab = function (k, ctl, cls) { return '<label class="f fl' + (cls ? ' ' + cls : '') + '"><span>' + T(k) + star(k) + '</span>' + ctl + '</label>'; };
  var aria = function (k) { return ' name="' + k + '" id="a-' + k + '"' + (req.indexOf(k) >= 0 ? ' aria-required="true"' : ''); };
  var inp = function (k, type, cls) { return lab(k, '<input' + aria(k) + ' type="' + (type || 'text') + '">', cls); };
  var sel = function (k, opts) { return lab(k, '<select' + aria(k) + '>' + UI.options(opts, '', 'اختر') + '</select>'); };
  var sec = function (title) { return '<div class="fsec">' + title + '</div>'; };
  el.innerHTML = '<div class="ph"><div><h1>إضافة طالب</h1><p class="sub">الحقول المعلّمة بـ <span class="req">*</span> مطلوبة لحفظ الطالب.</p></div></div>' +
    '<form class="panel addf" id="af" novalidate><div class="aform">' +
    sec('البيانات الشخصية') + inp('name', 'text', 'w2') + sel('gender', L.gender) + inp('mother', 'text', 'w2') + inp('birth_year') + inp('address', 'text', 'w3') +
    sec('البيانات الدراسية') + sel('degree', L.degree) + sel('dept', L.dept) +
    '<label class="f fl"><span>' + T('spec_exact') + '<span class="req" id="a-spec-star" aria-hidden="true" hidden>*</span></span><select name="spec_exact" id="a-spec_exact"><option value="">نفس القسم</option></select></label>' +
    sel('channel', L.channel) + inp('start_date', 'date') + sel('thesis_lang', L.thesis_lang) + inp('admit_order') + inp('admit_order_date', 'date') + inp('prev_avg') +
    sec('الوظيفة') + inp('job', 'text', 'w2') + inp('hire_date', 'date') +
    sec('ملاحظات') + '<label class="f fl w3"><span class="sr">' + T('notes') + '</span><textarea name="notes" id="a-notes" rows="2"></textarea></label>' +
    '</div><p class="err" id="a-err" role="alert" style="margin-top:12px"></p>' +
    '<div class="row add-act"><button class="btn pri" type="submit">' + Icon('add', 17) + 'حفظ الطالب</button><span class="pill" id="a-end" hidden></span></div></form>';
  var f = document.getElementById('af');
  // The exact-specialty list follows the department only; changing the degree or the date keeps the choice.
  var specFor = null;
  var sync = function () {
    var dept = f.dept.value, specs = L.spec_exact[dept];
    if (specFor !== dept) { specFor = dept; f.spec_exact.innerHTML = specs ? UI.options(specs, '', 'اختر') : '<option value="">نفس القسم</option>'; }
    document.getElementById('a-spec-star').hidden = !specs;
    var y = App.boot.settings.years[f.degree.value], end = document.getElementById('a-end');
    end.hidden = !(f.start_date.value && y);
    if (!end.hidden) end.innerHTML = Icon('calendar', 15) + 'تنتهي مدته في <span class="num">' + UI.fmt(addYears(f.start_date.value, y)) + '</span>';
  };
  f.dept.onchange = sync; f.degree.onchange = sync; f.start_date.onchange = sync;
  f.addEventListener('input', function (e) { if (e.target.getAttribute('aria-invalid')) e.target.removeAttribute('aria-invalid'); });
  f.addEventListener('change', function (e) { if (e.target.getAttribute('aria-invalid')) e.target.removeAttribute('aria-invalid'); });
  f.onsubmit = async function (e) {
    e.preventDefault();
    var x = UI.formData(f), err = document.getElementById('a-err');
    var miss = req.filter(function (k) { return !String(x[k] || '').trim(); });
    if (L.spec_exact[x.dept] && !x.spec_exact) miss.push('spec_exact');
    f.querySelectorAll('[aria-invalid]').forEach(function (n) { n.removeAttribute('aria-invalid'); });
    if (miss.length) {
      miss.forEach(function (k) { var n = document.getElementById('a-' + k); if (n) n.setAttribute('aria-invalid', 'true'); });
      err.textContent = 'أكمل الحقول المطلوبة: ' + miss.map(T).join('، ');
      var first = document.getElementById('a-' + miss[0]); var vis = first && first.closest('.dfield') ? first.closest('.dfield').querySelector('[data-dtext]') : first; if (vis) vis.focus();
      return;
    }
    x.spec_general = x.dept; if (!x.spec_exact) x.spec_exact = x.dept;
    try { var s = await Api.call('createStudent', { student: x }); App.rows = null; UI.toast('أُضيف الطالب ' + s.name); App.go('student-' + s.id); }
    catch (z) { err.textContent = z.message; }
  };
  f.name.focus();
};
