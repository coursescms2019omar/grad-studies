// Router and page frame: right sidebar, top bar with student search. Views live in js/views/*.js.
var App = { boot: null, user: null, rows: null, db: null };
(function () {
  var NAV = [['home', 'الرئيسية', 'home'], ['students', 'الطلبة', 'users'], ['courses', 'إدخال النتائج', 'check'],
    ['add', 'إضافة طالب', 'add'], ['import', 'استيراد دفعة', 'upload'], ['letters', 'كتب التأييد', 'file'], ['templates', 'قوالب الكتب', 'layout']];
  var CRUMB = { home: 'الرئيسية', students: 'الطلبة', student: 'الطلبة / صفحة الطالب', courses: 'إدخال النتائج', add: 'إضافة طالب', import: 'استيراد دفعة', letters: 'كتب التأييد', templates: 'قوالب الكتب' };
  App.title = function (sheet, key) { var c = SCHEMA.sheets[sheet].columns.filter(function (x) { return x[0] === key; })[0]; return c ? c[1] : key; };
  App.today = function () { return App.boot ? App.boot.today || todayBaghdad(new Date()) : todayBaghdad(new Date()); };
  // The browser keeps a copy of the data (App.db): loaded once at login, merged after each save,
  // and refreshed in the background so colleagues' changes show up. Screens read it with no waiting.
  App.Local = createActions();
  App.ctx = function () { return { user: App.user, today: todayBaghdad(new Date()), stamp: function () { return new Date().toISOString(); } }; };
  App.readLocal = function (action, data) { return JSON.parse(JSON.stringify(App.Local[action](App.db, data, App.ctx()))); };
  App.computeBoot = function () { return Object.assign(App.Local.bootstrap(App.db, {}, App.ctx()), { demo: !!APP_CONFIG.DEMO }); };
  App.loadSnapshot = async function (background) {
    var saves = App.saves || 0;
    App.starting = App.starting || Api.call('snapshot');
    try { var snap = await App.starting; } finally { App.starting = null; }
    if (background && (App.saves || 0) !== saves) return; // a save landed meanwhile; its rows are newer than this copy
    App.db = localDbFromSnapshot(snap); App.dbAt = Date.now(); App.rows = null; App.boot = App.computeBoot();
    Templates.sync();
  };
  App.refreshData = async function (redraw) {
    if (!App.db || App.refreshing) return;
    App.refreshing = true;
    try {
      await App.loadSnapshot(true);
      var h = (location.hash || '').slice(1), busy = document.querySelector('.veil') || /^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '');
      if (redraw && !busy && /^(home|students|)$/.test(h)) render();
    } catch (e) { /* keep the copy we have; the next save or refresh tries again */ } finally { App.refreshing = false; }
  };
  setInterval(function () { if (document.visibilityState === 'visible' && Date.now() - (App.dbAt || 0) > 170000) App.refreshData(true); }, 30000);
  window.addEventListener('focus', function () { if (Date.now() - (App.dbAt || 0) > 60000) App.refreshData(true); });
  App.loadRows = async function () {
    if (!App.rows) App.rows = App.readLocal('listStudents', {});
    return App.rows;
  };
  App.go = function (hash) { if (location.hash === '#' + hash) render(); else location.hash = '#' + hash; };

  function frame(route) {
    var rows = App.rows || [], today = App.today();
    var urgent = rows.filter(function (r) { return r.timeline.color === 'red' || r.timeline.color === 'expired'; }).length;
    var cnt = { home: urgent ? '<span class="cnt hot">' + urgent + '</span>' : '', students: '<span class="cnt">' + rows.length + '</span>' };
    var demoN = App.boot && App.boot.demoCount;
    var demo = APP_CONFIG.DEMO ? '<div class="demo-card">نسخة تجريبية ببيانات وهمية. ما تجرّبه يبقى في هذا المتصفح ولا يصل إلى جوجل شيت.' +
      '<br><button id="demo-reset">' + Icon('reset', 15) + 'إعادة البيانات التجريبية</button></div>'
      : demoN ? '<div class="demo-card">في النظام ' + demoN + ' طالباً وهمياً للتجربة. امسحهم قبل إدخال الطلبة الحقيقيين.' +
      '<br><button id="demo-clear">' + Icon('close', 15) + 'مسح البيانات الوهمية</button></div>' : '';
    return '<div class="frame" id="frame"><aside class="side-nav" aria-label="القائمة">' +
      '<div class="logo"><span class="mark">' + Icon('cap', 22) + '</span><div><b>نظام الدراسات العليا</b><small>كلية علوم الحاسوب والرياضيات</small></div></div>' +
      '<div class="nav-l">العمل اليومي</div>' + NAV.map(function (n, i) {
        return (i === 4 ? '<div class="nav-l">الإدخال والكتب</div>' : '') + '<a class="nv' + (route === n[0] ? ' on' : '') + '" href="#' + n[0] + '"' + (route === n[0] ? ' aria-current="page"' : '') + '>' +
          Icon(n[2], 19) + '<span>' + n[1] + '</span>' + (cnt[n[0]] || '') + '</a>'; }).join('') +
      '<div class="side-foot">' + demo + '<div class="me"><span class="avatar">' + UI.esc((App.user || '؟').charAt(0)) + '</span><span class="who-n">' + UI.esc(App.user) + '</span>' +
      '<button id="logout" title="خروج" aria-label="خروج">' + Icon('logout', 19) + '</button></div><div class="credit">designed by OMAR INAAM</div></div></aside>' +
      '<div class="veil-nav" id="veil-nav"></div><div><header class="topbar"><button class="menu" id="menu" aria-label="القائمة">' + Icon('menu', 20) + '</button>' +
      '<span class="crumb">' + (CRUMB[route] || '') + '</span>' +
      '<div class="gsearch">' + Icon('search', 18) + '<input id="gq" type="search" placeholder="ابحث عن طالب بالاسم" autocomplete="off" aria-label="ابحث عن طالب"><kbd>/</kbd><div class="gdrop" id="gdrop" hidden></div></div>' +
      '<span class="today">' + Icon('calendar', 16) + UI.fmt(today) + '</span></header><main id="view"></main></div></div>';
  }

  function wire() {
    var fr = document.getElementById('frame');
    document.getElementById('menu').onclick = function () { fr.classList.add('open'); };
    document.getElementById('veil-nav').onclick = function () { fr.classList.remove('open'); };
    document.getElementById('logout').onclick = function () { Api.setSession(null); App.boot = null; App.rows = null; App.db = null; location.hash = '#login'; render(); };
    var rb = document.getElementById('demo-reset');
    if (rb) rb.onclick = function () { MockApi.reset(); App.rows = null; App.db = null; UI.toast('أُعيدت البيانات التجريبية'); render(); };
    var cb = document.getElementById('demo-clear');
    if (cb) cb.onclick = function () {
      UI.modal('مسح البيانات الوهمية', '<p style="margin:0">سيُحذف ' + App.boot.demoCount + ' طالباً وهمياً وكل نتائجهم وتمديداتهم وكتبهم من الشيت. الطلبة الذين أدخلتموهم أنتم لا يُمسّون. لا يمكن التراجع عن هذا.</p>',
        [{ label: 'نعم، امسح البيانات الوهمية', cls: 'pri', onClick: async function () {
          var r = await Api.call('clearDemo'); App.boot = null; App.rows = null; UI.toast('مُسح ' + r.removed + ' طالباً وهمياً'); render();
        } }, { label: 'إلغاء' }]);
    };
    var q = document.getElementById('gq'), drop = document.getElementById('gdrop'), hits = [], sel = 0;
    var show = function () {
      var v = q.value.trim();
      hits = v ? (App.rows || []).filter(function (r) { return matchesSearch(r.student.name, v); }).slice(0, 8) : [];
      sel = 0; drop.hidden = !v;
      drop.innerHTML = hits.length ? hits.map(function (r, i) { var s = r.student;
        return '<a href="#student-' + encodeURIComponent(s.id) + '" class="' + (i === sel ? 'on' : '') + '"><span>' + UI.esc(s.name) + '<br><small>' + UI.esc(s.dept + '، ' + s.degree) + '</small></span>' + UI.pill(s.status) + '</a>'; }).join('')
        : '<p class="empty" style="padding:8px 10px">لا يوجد طالب بهذا الاسم</p>';
    };
    q.addEventListener('input', show);
    q.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { q.value = ''; drop.hidden = true; q.blur(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % Math.max(hits.length, 1);
        drop.querySelectorAll('a').forEach(function (a, i) { a.classList.toggle('on', i === sel); }); }
      if (e.key === 'Enter' && hits[sel]) { e.preventDefault(); drop.hidden = true; q.value = ''; App.go('student-' + hits[sel].student.id); }
    });
    q.addEventListener('blur', function () { setTimeout(function () { drop.hidden = true; }, 150); });
    drop.addEventListener('mousedown', function (e) { var a = e.target.closest('a'); if (a) { e.preventDefault(); drop.hidden = true; q.value = ''; location.hash = a.getAttribute('href'); } });
  }
  document.addEventListener('keydown', function (e) {
    var t = e.target.tagName;
    if (e.key === '/' && t !== 'INPUT' && t !== 'TEXTAREA' && t !== 'SELECT') { var q = document.getElementById('gq'); if (q) { e.preventDefault(); q.focus(); } }
  });

  async function render() {
    var h = (location.hash || '').slice(1), dash = h.indexOf('-'), route = dash > 0 ? h.slice(0, dash) : h, param = dash > 0 ? h.slice(dash + 1) : '';
    var s = Api.session(), app = document.getElementById('app');
    document.getElementById('modal-root').innerHTML = '';
    if (!s) { App.user = null; return Views.login(app); }
    App.user = s.user;
    try {
      if (!App.db) await App.loadSnapshot();
      App.boot = App.computeBoot();
      await App.loadRows();
    } catch (e) { app.innerHTML = '<p class="boot err">' + UI.esc(e.message) + '</p>'; return; }
    if (!Views[route] || route === 'login') { route = 'home'; param = ''; }
    var navRoute = route === 'student' ? 'students' : route;
    app.innerHTML = frame(navRoute);
    var crumb = app.querySelector('.crumb'); if (crumb && route === 'student') crumb.textContent = CRUMB.student;
    wire();
    var view = document.getElementById('view');
    view.innerHTML = '<p class="muted">جاري التحميل…</p>';
    try { await Views[route](view, decodeURIComponent(param)); }
    catch (e) { view.innerHTML = '<div class="panel"><p class="err">' + UI.esc(e.message) + '</p></div>'; }
    window.scrollTo(0, 0);
  }
  App.render = render;
  window.addEventListener('hashchange', render);
  render();
})();
