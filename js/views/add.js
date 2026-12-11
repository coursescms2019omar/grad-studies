Views.add = async function (el) {
  var L = App.boot.lists, T = function (k) { return App.title('students', k); };
  var req = ['name', 'gender', 'mother', 'dept', 'degree', 'start_date'];
  var inp = function (k, type) { return '<label class="f">' + T(k) + (req.indexOf(k) >= 0 ? ' *' : '') + '<input name="' + k + '" id="a-' + k + '" type="' + (type || 'text') + '"></label>'; };
  var sel = function (k, opts) { return '<label class="f">' + T(k) + (req.indexOf(k) >= 0 ? ' *' : '') + '<select name="' + k + '" id="a-' + k + '">' + UI.options(opts, '', 'اختر') + '</select></label>'; };
  el.innerHTML = '<div class="ph"><div><h1>إضافة طالب</h1><p class="sub">لطالب يُقبل بعد الاستيراد. الحقول المعلّمة بـ * مطلوبة.</p></div></div>' +
    '<form class="panel" id="af" novalidate><div class="form">' + inp('name') + sel('gender', L.gender) + inp('mother') + sel('dept', L.dept) + sel('degree', L.degree) +
    '<label class="f">' + T('spec_exact') + '<select name="spec_exact" id="a-spec_exact"><option value="">نفس القسم</option></select></label>' + sel('channel', L.channel) +
    inp('start_date', 'date') + sel('thesis_lang', L.thesis_lang) + inp('admit_order') + inp('admit_order_date', 'date') + inp('job') + '</div>' +
    '<p class="err" id="a-err" style="margin-top:12px"></p><div class="row" style="margin-top:18px"><button class="btn pri" type="submit">' + Icon('add', 17) + 'حفظ الطالب</button><span class="muted" id="a-end"></span></div></form>';
  var f = document.getElementById('af');
  var sync = function () {
    var dept = f.dept.value, specs = L.spec_exact[dept];
    f.spec_exact.innerHTML = specs ? UI.options(specs, '', 'اختر') : '<option value="">نفس القسم</option>';
    var y = App.boot.settings.years[f.degree.value];
    document.getElementById('a-end').textContent = f.start_date.value && y ? 'تنتهي مدته في ' + UI.fmt(addYears(f.start_date.value, y)) : '';
  };
  f.dept.onchange = sync; f.degree.onchange = sync; f.start_date.onchange = sync;
  f.onsubmit = async function (e) {
    e.preventDefault();
    var x = UI.formData(f), miss = req.filter(function (k) { return !x[k]; });
    var err = document.getElementById('a-err');
    if (miss.length) { err.textContent = 'أكمل: ' + miss.map(T).join('، '); document.getElementById('a-' + miss[0]).focus(); return; }
    if (L.spec_exact[x.dept] && !x.spec_exact) { err.textContent = 'اختر التخصص الدقيق'; return; }
    x.spec_general = x.dept; if (!x.spec_exact) x.spec_exact = x.dept;
    try { var s = await Api.call('createStudent', { student: x }); App.rows = null; UI.toast('أُضيف الطالب ' + s.name); App.go('student-' + s.id); }
    catch (z) { err.textContent = z.message; }
  };
  f.name.focus();
};
