var Views = window.Views || {};
// Login: one password for the unit. While it is typed, a small request wakes the server so the login answers sooner;
// the login answer carries the whole data, so the system opens with one request.
Views.login = async function (app) {
  app.innerHTML = '<div class="login"><section class="brandside">' +
    '<div class="uni"><img src="img/csm-logo.jpg" alt="شعار كلية علوم الحاسوب والرياضيات"><div><b>جامعة الموصل</b><span>كلية علوم الحاسوب والرياضيات</span></div></div>' +
    '<h1>نظام الدراسات العليا</h1>' +
    '<p class="credit">designed by OMAR INAAM</p></section>' +
    '<section class="formside"><form class="card" id="lf" novalidate><h2>تسجيل الدخول</h2>' +
    '<label class="f">كلمة المرور<input id="lf-pin" type="password" autocomplete="current-password"></label>' +
    '<p class="err" id="lf-err" role="alert"></p><button class="btn pri" type="submit" id="lf-go">دخول</button>' +
    '<div class="lprog" id="lf-prog" hidden><div class="track"><i></i></div><span>جاري تسجيل الدخول…</span></div>' +
    (APP_CONFIG.DEMO ? '<p class="small" style="margin:0;text-align:center">نسخة تجريبية: كلمة المرور 1234</p>' : '') + '</form></section></div>';
  var pin = document.getElementById('lf-pin');
  pin.focus();
  Api.server('ping').catch(function () {});

  document.getElementById('lf').onsubmit = async function (e) {
    e.preventDefault();
    var err = document.getElementById('lf-err'), go = document.getElementById('lf-go'), prog = document.getElementById('lf-prog');
    err.textContent = '';
    if (!pin.value) { err.textContent = 'اكتب كلمة المرور'; pin.focus(); return; }
    go.disabled = true; go.hidden = true; prog.hidden = false;
    try {
      var s = await Api.call('login', { pin: pin.value });
      Api.setSession({ token: s.token, user: s.user, weak: !!s.weakPassword });
      App.boot = null; App.rows = null; App.user = s.user;
      App.useSnapshot(s.snapshot);
      if (location.hash === '#home') App.render(); else location.hash = '#home';
    } catch (x) {
      err.textContent = x.message; go.disabled = false; go.hidden = false; prog.hidden = true; pin.select();
    }
  };
};
window.Views = Views;
