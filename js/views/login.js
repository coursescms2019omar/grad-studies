var Views = window.Views || {};
Views.login = async function (app) {
  app.innerHTML = '<div class="login"><section class="brandside"><div class="logo" style="padding:0"><span class="mark">' + Icon('cap', 22) + '</span>' +
    '<div><b>جامعة الموصل</b><small>كلية علوم الحاسوب والرياضيات</small></div></div>' +
    '<div><h1>نظام الدراسات العليا</h1><p>متابعة طلبة الدبلوم العالي والماجستير والدكتوراه: المدد والتمديدات والبحث وكتب التأييد في مكان واحد، مع تنبيه قبل نهاية المدة بثلاثة أشهر.</p></div>' +
    '<p class="credit" style="text-align:start;position:relative;z-index:1">designed by OMAR INAAM</p></section>' +
    '<section class="formside"><form class="card" id="lf" novalidate><div><h2 style="font-size:24px;margin:0">تسجيل الدخول</h2><p class="sub" style="margin-top:4px">اختر اسمك واكتب رمزك المكوّن من 4 أرقام.</p></div>' +
    '<label class="f">الموظف<select id="lf-name"><option>جاري التحميل…</option></select></label>' +
    '<label class="f">الرمز<input id="lf-pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></label>' +
    '<p class="err" id="lf-err"></p><button class="btn pri" type="submit">' + Icon('lock', 17) + 'دخول</button>' +
    (APP_CONFIG.DEMO ? '<p class="note" style="margin:0">للتجربة: عمر 1234، ميادة 1111، ايمان 2222</p>' : '') + '</form></section></div>';
  var names = await Api.call('listUsers');
  document.getElementById('lf-name').innerHTML = UI.options(names);
  document.getElementById('lf-pin').focus();
  document.getElementById('lf').onsubmit = async function (e) {
    e.preventDefault();
    var err = document.getElementById('lf-err'); err.textContent = '';
    try {
      var s = await Api.call('login', { name: document.getElementById('lf-name').value, pin: document.getElementById('lf-pin').value });
      Api.setSession(s); App.boot = null; App.rows = null; App.db = null; location.hash = '#home'; App.render();
    } catch (x) { err.textContent = x.message; }
  };
};
window.Views = Views;
