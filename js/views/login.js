var Views = window.Views || {};
// Login: the unit's one 4-digit code, typed on a keypad (or the keyboard); the 4th digit logs in.
// While the page is open, a small request wakes the server so the login answers sooner;
// the login answer carries the whole data, so the system opens with one request.
Views.login = async function (app) {
  var touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
  app.innerHTML = '<div class="login"><section class="brandside">' +
    '<div class="uni"><img src="img/csm-logo.jpg" alt="شعار كلية علوم الحاسوب والرياضيات"><div><b>جامعة الموصل</b><span>كلية علوم الحاسوب والرياضيات</span></div></div>' +
    '<h1>نظام الدراسات العليا</h1>' +
    '<p class="credit">designed by OMAR INAAM</p></section>' +
    '<section class="formside"><form class="card" id="lf" novalidate><h2>تسجيل الدخول</h2>' +
    '<p class="pin-ask">أدخل الرمز</p>' +
    // the real field sits invisibly over the four dots: the keyboard, paste and password managers all work on it
    // not a password field: a browser that saved an old code would fill it in and log in with it at the first tap
    '<div class="pin-dots" id="lf-dots"><input id="lf-pin" type="text" inputmode="' + (touch ? 'none' : 'numeric') + '" maxlength="4" autocomplete="one-time-code" spellcheck="false" autocapitalize="off" aria-label="رمز الدخول، 4 أرقام" aria-describedby="lf-err">' +
    '<i></i><i></i><i></i><i></i></div>' +
    '<p class="err" id="lf-err" role="alert"></p>' +
    '<div class="pin-pad" id="lf-pad">' + keys.map(function (k) {
      return k === '' ? '<span></span>' : k === 'del' ? '<button type="button" class="pk" data-k="del" aria-label="حذف آخر رقم">' + Icon('backspace', 26) + '</button>'
        : '<button type="button" class="pk num" data-k="' + k + '">' + k + '</button>';
    }).join('') + '</div>' +
    '<div class="lprog" id="lf-prog" hidden><div class="track"><i></i></div><span>جاري تسجيل الدخول…</span></div>' +
    (APP_CONFIG.DEMO ? '<p class="small" style="margin:0;text-align:center">نسخة تجريبية: الرمز 1234</p>' : '') + '</form></section></div>';
  var pin = document.getElementById('lf-pin'), dots = document.getElementById('lf-dots'), pad = document.getElementById('lf-pad'),
      err = document.getElementById('lf-err'), prog = document.getElementById('lf-prog'), busy = false;
  // The code is what was typed or tapped here, kept in `code`; the field only mirrors it. Anything else that writes into the
  // field (a browser filling in a saved code) is thrown away, so only the fourth digit typed here logs in.
  var code = '';
  pin.value = '';
  if (!touch) pin.focus();
  Api.server('ping').catch(function () {});

  function show() { if (pin.value !== code) pin.value = code; dots.querySelectorAll('i').forEach(function (d, i) { d.classList.toggle('on', i < code.length); }); }
  function setBusy(b) { busy = b; prog.hidden = !b; pad.querySelectorAll('button').forEach(function (x) { x.disabled = b; }); pin.readOnly = b; }
  async function login() {
    if (busy || code.length !== 4) return;
    err.textContent = ''; setBusy(true);
    try {
      var s = await Api.call('login', { pin: code });
      document.removeEventListener('keydown', typed);
      Api.setSession({ token: s.token, user: s.user, weak: !!s.weakPassword });
      App.boot = null; App.rows = null; App.user = s.user;
      App.useSnapshot(s.snapshot);
      if (location.hash === '#home') App.render(); else location.hash = '#home';
    } catch (x) {
      setBusy(false); err.textContent = x.message; code = ''; show();
      dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake');
      if (!touch) pin.focus();
    }
  }
  function set(v) {
    code = String(v).replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); }).replace(/[^0-9]/g, '').slice(0, 4);
    if (code) err.textContent = ''; show(); if (code.length === 4) login();
  }
  function press(k) { if (!busy) set(k === 'del' ? code.slice(0, -1) : code + k); }
  // typing, deleting or pasting in the field counts; an input event of another kind (autofill) puts the field back
  pin.addEventListener('input', function (e) {
    if (busy || !/^(insertText|insertFromPaste|deleteContent|insertCompositionText)/.test(e.inputType || '')) return show();
    set(pin.value);
  });
  pin.addEventListener('change', show);
  // a keypad tap keeps the cursor in the field (no keyboard pops up on a phone, typing carries on on a computer)
  pad.addEventListener('mousedown', function (e) { if (e.target.closest('.pk')) e.preventDefault(); });
  pad.addEventListener('click', function (e) { var b = e.target.closest('.pk'); if (b) press(b.dataset.k); });
  // digits typed while the field is not focused still count
  function typed(e) {
    if (!document.body.contains(pin)) return document.removeEventListener('keydown', typed);
    if (document.activeElement === pin || e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key.replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); });
    if (/^[0-9]$/.test(k)) { e.preventDefault(); press(k); } else if (k === 'Backspace') { e.preventDefault(); press('del'); }
  }
  document.addEventListener('keydown', typed);
  document.getElementById('lf').onsubmit = function (e) { e.preventDefault(); login(); };
};
window.Views = Views;
