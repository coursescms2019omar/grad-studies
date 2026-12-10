var Views = window.Views || {};
// Login: staff name and 4-digit code. The staff list shows at once from this browser's last copy and refreshes
// in the background; the login answer carries the whole data, so the system opens with one request.
Views.login = async function (app) {
  var cached = [], last = '';
  try { cached = JSON.parse(localStorage.getItem('gs_staff_names') || '[]'); last = localStorage.getItem('gs_last_user') || ''; } catch (e) {}
  app.innerHTML = '<div class="login"><section class="brandside">' +
    '<div class="uni"><img src="img/csm-logo.jpg" alt="شعار كلية علوم الحاسوب والرياضيات"><div><b>جامعة الموصل</b><span>كلية علوم الحاسوب والرياضيات</span></div></div>' +
    '<h1>نظام الدراسات العليا</h1>' +
    '<p class="credit">designed by OMAR INAAM</p></section>' +
    '<section class="formside"><form class="card" id="lf" novalidate><h2>تسجيل الدخول</h2>' +
    '<label class="f">الموظف<select id="lf-name"></select></label>' +
    '<label class="f">الرمز<input id="lf-pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></label>' +
    '<p class="err" id="lf-err" role="alert"></p><button class="btn pri" type="submit" id="lf-go">دخول</button>' +
    '<div class="lprog" id="lf-prog" hidden><div class="track"><i></i></div><span>جاري تسجيل الدخول…</span></div>' +
    (APP_CONFIG.DEMO ? '<p class="small" style="margin:0;text-align:center">نسخة تجريبية: عمر 1234، ميادة 1111، ايمان 2222</p>' : '') + '</form></section></div>';
  var sel = document.getElementById('lf-name'), pin = document.getElementById('lf-pin');
  var fill = function (names) {
    var cur = sel.value || last;
    sel.innerHTML = names.length ? UI.options(names, names.indexOf(cur) >= 0 ? cur : names[0]) : '<option value="">جاري تحميل الأسماء…</option>';
  };
  fill(cached);
  pin.focus();
  // Fresh names from the sheet (this also wakes the server before the login request).
  Api.call('listUsers').then(function (names) {
    try { localStorage.setItem('gs_staff_names', JSON.stringify(names)); } catch (e) {}
    if (document.body.contains(sel)) fill(names);
  }).catch(function (x) { if (!cached.length) document.getElementById('lf-err').textContent = x.message; });

  document.getElementById('lf').onsubmit = async function (e) {
    e.preventDefault();
    var err = document.getElementById('lf-err'), go = document.getElementById('lf-go'), prog = document.getElementById('lf-prog');
    err.textContent = '';
    if (!sel.value) { err.textContent = 'انتظر ظهور أسماء الموظفين ثم اختر اسمك'; return; }
    if (!/^\d{4}$/.test(pin.value)) { err.textContent = 'اكتب الرمز المكوّن من 4 أرقام'; pin.focus(); return; }
    go.disabled = true; go.hidden = true; prog.hidden = false;
    try {
      var s = await Api.call('login', { name: sel.value, pin: pin.value });
      try { localStorage.setItem('gs_last_user', s.user); } catch (x) {}
      Api.setSession({ token: s.token, user: s.user });
      App.boot = null; App.rows = null; App.user = s.user;
      App.useSnapshot(s.snapshot);
      if (location.hash === '#home') App.render(); else location.hash = '#home';
    } catch (x) {
      err.textContent = x.message; go.disabled = false; go.hidden = false; prog.hidden = true; pin.select();
    }
  };
};
window.Views = Views;
