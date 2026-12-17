// Settings: the unit's 4-digit login code (kept on the server only) and the name written in letters for «اسم_الموظف».
Views.settings = async function (el) {
  var writer = App.Local.writerName(App.db);
  el.innerHTML = '<div class="ph"><div><h1>الإعدادات</h1></div></div><div class="grid2">' +
    '<section class="panel"><h2>تغيير رمز الدخول</h2><form id="pw" class="set-form" novalidate>' +
    '<label class="f">الرمز الحالي<input name="current" type="password" inputmode="numeric" maxlength="4" autocomplete="current-password"></label>' +
    '<label class="f">الرمز الجديد<input name="next" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password"></label>' +
    '<label class="f">أعد كتابة الرمز الجديد<input name="again" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password"></label>' +
    '<p class="muted small" style="margin:0">4 أرقام، غير 1234 وليس رقماً واحداً مكرراً. بعد التغيير يخرج كل من دخل بالرمز القديم.</p>' +
    '<p class="err" data-err role="alert"></p><div><button class="btn pri" type="submit">' + Icon('lock', 17) + 'حفظ الرمز</button></div></form></section>' +
    '<section class="panel"><h2>الاسم في الكتب</h2><form id="wr" class="set-form" novalidate>' +
    '<label class="f">الاسم الذي يُكتب مكان «اسم_الموظف» في القوالب<input name="writer" value="' + UI.esc(writer) + '"></label>' +
    '<p class="muted small" style="margin:0">يظهر في سطر أسفل الكتاب وفي سجل العمليات.</p>' +
    '<div><button class="btn pri" type="submit">' + Icon('check', 17) + 'حفظ الاسم</button></div></form></section>' +
    '<section class="panel"><h2>اسم العميد</h2><form id="dn" class="set-form" novalidate>' +
    '<label class="f">يُكتب فوق كلمة «العميد» في الأمر الإداري بتشكيل لجنة المناقشة<input name="dean" value="' + UI.esc(App.Local.deanName(App.db)) + '" placeholder="مثل: أ.د. الاسم الثلاثي"></label>' +
    '<div><button class="btn pri" type="submit">' + Icon('check', 17) + 'حفظ اسم العميد</button></div></form></section></div>';
  var pw = document.getElementById('pw');
  pw.onsubmit = async function (e) {
    e.preventDefault();
    var x = UI.formData(pw), err = pw.querySelector('[data-err]'), b = pw.querySelector('button[type=submit]');
    err.textContent = '';
    if (!x.current) return void (err.textContent = 'اكتب الرمز الحالي');
    var bad = pinProblem(x.next); if (bad) return void (err.textContent = bad);
    if (x.next !== x.again) return void (err.textContent = 'الرمزان الجديدان غير متطابقين');
    UI.busy(b, true);
    try {
      await Api.call('changePassword', { current: x.current, next: x.next }); pw.reset(); UI.toast('تم تغيير الرمز، استعمله في الدخول القادم');
      var ses = Api.session(); if (ses && ses.weak) { ses.weak = false; Api.setSession(ses); App.render(); }
    }
    catch (y) { err.textContent = y.message; }
    finally { UI.busy(b, false); }
  };
  document.getElementById('dn').onsubmit = async function (e) {
    e.preventDefault();
    try { await Api.call('setSetting', { key: 'dean_name', value: String(UI.formData(e.target).dean || '').trim() }); UI.toast('حُفظ اسم العميد'); }
    catch (y) { UI.toast(y.message, true); }
  };
  var wr = document.getElementById('wr');
  wr.onsubmit = async function (e) {
    e.preventDefault();
    var v = String(UI.formData(wr).writer || '').trim();
    try { await Api.call('setSetting', { key: 'writer_name', value: v }); App.user = App.Local.writerName(App.db); UI.toast('حُفظ الاسم'); }
    catch (y) { UI.toast(y.message, true); }
  };
};
