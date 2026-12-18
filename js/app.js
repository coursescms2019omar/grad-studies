// Router and page frame: header across the top, grouped sidebar on the right. Views live in js/views/*.js.
var App = { boot: null, user: null, rows: null, db: null };
(function () {
  var NAV = [['home', 'الرئيسية', 'home'], ['students', 'الطلبة', 'users'], ['courses', 'إدخال النتائج', 'check'],
    ['add', 'إضافة طالب', 'add'], ['import', 'استيراد دفعة', 'upload'], ['letters', 'كتب التأييد', 'file'], ['templates', 'قوالب الكتب', 'layout'], ['report', 'المدة المتبقية', 'hourglass'], ['settings', 'الإعدادات', 'lock'],
    ['dcal', 'رزنامة المناقشات', 'calendar'], ['dfiles', 'ملفات المناقشة', 'sheet'], ['dex', 'الأساتذة', 'user']];
  App.title = function (sheet, key) { var c = SCHEMA.sheets[sheet].columns.filter(function (x) { return x[0] === key; })[0]; return c ? c[1] : key; };
  App.today = function () { return App.boot ? App.boot.today || todayBaghdad(new Date()) : todayBaghdad(new Date()); };
  // The browser keeps a copy of the data (App.db): loaded once at login, merged after each save,
  // and refreshed in the background so colleagues' changes show up. Screens read it with no waiting.
  App.Local = createActions();
  App.ctx = function () { return { user: App.db ? App.Local.writerName(App.db) : '', today: todayBaghdad(new Date()), stamp: function () { return new Date().toISOString(); } }; };
  App.readLocal = function (action, data) { return JSON.parse(JSON.stringify(App.Local[action](App.db, data, App.ctx()))); };
  App.computeBoot = function () { return Object.assign(App.Local.bootstrap(App.db, {}, App.ctx()), { demo: !!APP_CONFIG.DEMO }); };
  App.loadSnapshot = async function (background) {
    if (background && Api.pending()) return; // saves are on their way; their answers bring the fresh rows
    var saves = App.saves || 0;
    App.starting = App.starting || Api.call('snapshot');
    try { var snap = await App.starting; } finally { App.starting = null; }
    if (background && ((App.saves || 0) !== saves || Api.pending())) return; // a save landed meanwhile; its rows are newer than this copy
    App.useSnapshot(snap);
  };
  App.useSnapshot = function (snap) {
    App.db = localDbFromSnapshot(snap); App.dbAt = Date.now(); App.rows = null; App.boot = App.computeBoot();
    Templates.sync();
  };
  // A save the server refused: show the server's copy again, on whatever page is open.
  App.revert = async function () {
    try { await App.loadSnapshot(); } catch (e) {}
    if (!document.querySelector('.veil')) render();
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

  // Navigation in groups, like the ministry system: a group title that folds, items with count badges.
  var GROUPS = [['work', 'العمل اليومي', ['home', 'students', 'courses', 'add']], ['books', 'الإدخال والكتب', ['import', 'letters', 'templates']], ['defense', 'المناقشات', ['dcal', 'dfiles', 'dex']], ['reports', 'التقارير', ['report']], ['sys', 'النظام', ['settings']]];
  var GROUP_OF = {}; GROUPS.forEach(function (g) { g[2].forEach(function (r) { GROUP_OF[r] = g[1]; }); });
  var NAMES = {}; NAV.forEach(function (n) { NAMES[n[0]] = n; });
  var folded = function () { try { return JSON.parse(localStorage.getItem('gs_nav_folded') || '{}'); } catch (e) { return {}; } };
  function frame(route, sub) {
    var rows = App.rows || [], ses = Api.session(), weak = !APP_CONFIG.DEMO && !!(ses && ses.weak);
    var urgent = rows.filter(function (r) { return r.timeline.color === 'red' || r.timeline.color === 'expired'; }).length;
    var inCourses = rows.filter(function (r) { return r.student.status === 'مرحلة الكورسات' || r.student.status === 'عائد بالاستمرارية'; }).length;
    var cnt = { home: urgent ? '<span class="cnt hot" title="أقل من 3 أشهر أو انتهت">' + urgent + '</span>' : '',
      students: '<span class="cnt">' + rows.length + '</span>', report: (function () { var r = nearEndReport(rows, App.today(), 3), n = r.soon.length + r.ended.length; return n ? '<span class="cnt hot" title="3 أشهر فأقل أو انتهت">' + n + '</span>' : ''; })(), courses: inCourses ? '<span class="cnt">' + inCourses + '</span>' : '' };
    var fold = folded();
    // the defense counts: defenses in the next 30 days, files still needing work, examiners in the database
    if (App.db && window.Def) {
      var soon = Def.addDays(App.today(), 30), up = App.db.research.filter(function (r) { var st = Def.student(r.student_id); return r.defense_date && r.defense_date >= App.today() && r.defense_date <= soon && st && !Def.GONE[st.status]; }).length;
      var todo = Def.files().filter(function (st) { return Def.WORK[Def.stage(st).key]; }).length;
      cnt.dcal = up ? '<span class="cnt" title="مناقشات الثلاثين يوماً القادمة">' + up + '</span>' : '';
      cnt.dfiles = todo ? '<span class="cnt hot" title="ملفات استُلم محضرها ولم يصدر أمرها بعد">' + todo + '</span>' : '';
      cnt.dex = '<span class="cnt">' + (App.db.examiners || []).length + '</span>';
    }
    var crumb = sub === 'student' ? '<a href="#students">الطلبة</a>' + Icon('chevl', 14) + '<span>صفحة الطالب</span>'
      : sub === 'dfile' ? '<span>المناقشات</span>' + Icon('chevl', 14) + '<a href="#dfiles">ملفات المناقشة</a>' + Icon('chevl', 14) + '<span>ملف المناقشة</span>'
      : '<span>' + (GROUP_OF[route] || '') + '</span>' + Icon('chevl', 14) + '<span>' + ((NAMES[route] || [])[1] || '') + '</span>';
    return '<div class="shell" id="frame"><header class="topbar"><button class="menu" id="menu" aria-label="القائمة">' + Icon('menu', 20) + '</button>' +
      '<a class="brand" href="#home"><img src="img/csm-logo.jpg" alt="شعار كلية علوم الحاسوب والرياضيات"><div><b>نظام الدراسات العليا</b><small>كلية علوم الحاسوب والرياضيات</small></div></a>' +
      '<div class="tb-end"><span id="saving" class="saving" role="status" hidden></span><span class="today" title="تاريخ اليوم">' + Icon('calendar', 16) + '<span class="num">' + UI.fmt(App.today()) + '</span></span>' +
      '<div class="me"><button class="btn ghost sm" id="logout" title="تسجيل الخروج">' + Icon('logout', 18) + 'خروج</button></div></div></header>' +
      '<aside class="side-nav" aria-label="القائمة">' + GROUPS.map(function (g) {
        return '<div class="grp' + (fold[g[0]] ? ' closed' : '') + '" data-g="' + g[0] + '"><button class="grp-h" type="button" aria-expanded="' + !fold[g[0]] + '"><span>' + g[1] + '</span>' + Icon('chev', 17) + '</button><div class="grp-b">' +
          g[2].map(function (r) { var n = NAMES[r];
            return '<a class="nv' + (route === r ? ' on' : '') + '" href="#' + r + '"' + (route === r ? ' aria-current="page"' : '') + '>' + Icon(n[2], 19) + '<span>' + n[1] + '</span>' + (cnt[r] || '') + '</a>'; }).join('') + '</div></div>'; }).join('') +
      '<div class="side-foot"><div class="credit">designed by OMAR INAAM</div></div></aside>' +
      '<div class="veil-nav" id="veil-nav"></div><main>' + (weak && route !== 'settings' ? '<div class="weak-pass" role="alert">' + Icon('alert', 18) +
      '<span>رمز الدخول ما زال 1234، وعنوان النظام عام على الإنترنت. <a href="#settings">غيّره من الإعدادات</a></span></div>' : '') +
      '<nav class="crumbs" aria-label="المسار">' + crumb + '</nav><div id="view"></div></main></div>';
  }

  function wire() {
    var fr = document.getElementById('frame');
    document.getElementById('menu').onclick = function () { fr.classList.toggle('open'); };
    document.getElementById('veil-nav').onclick = function () { fr.classList.remove('open'); };
    document.getElementById('logout').onclick = async function () {
      // saves still on their way finish first, so nothing typed is lost
      if (Api.pending()) { this.disabled = true; UI.toast('لحظة، يكتمل حفظ آخر التغييرات ثم يتم الخروج'); await Api.drained(); }
      Api.setSession(null); App.boot = null; App.rows = null; App.db = null; location.hash = '#login'; render();
    };
    fr.querySelectorAll('.grp-h').forEach(function (b) {
      b.onclick = function () {
        var g = b.parentNode, f = folded(); g.classList.toggle('closed');
        f[g.dataset.g] = g.classList.contains('closed'); b.setAttribute('aria-expanded', String(!f[g.dataset.g]));
        try { localStorage.setItem('gs_nav_folded', JSON.stringify(f)); } catch (e) {}
      };
    });
  }

  // A save re-draws the same page: it stays where the reader was. Only moving to another page starts at the top.
  var lastHash = null;
  async function render() {
    var same = location.hash === lastHash, keepY = window.scrollY; lastHash = location.hash;
    var h = (location.hash || '').slice(1), dash = h.indexOf('-'), route = dash > 0 ? h.slice(0, dash) : h, param = dash > 0 ? h.slice(dash + 1) : '';
    var s = Api.session(), app = document.getElementById('app');
    document.getElementById('modal-root').innerHTML = '';
    if (!s) { App.user = null; return Views.login(app); }
    App.user = App.db ? App.Local.writerName(App.db) : s.user;
    try {
      if (!App.db) await App.loadSnapshot();
      App.boot = App.computeBoot();
      await App.loadRows();
    } catch (e) { app.innerHTML = '<p class="boot err">' + UI.esc(e.message) + '</p>'; return; }
    if (!Views[route] || route === 'login') { route = 'home'; param = ''; }
    var navRoute = route === 'student' ? 'students' : route === 'dfile' ? 'dfiles' : route;
    app.innerHTML = frame(navRoute, route === 'student' || route === 'dfile' ? route : '');
    wire(); Api.notify();
    var view = document.getElementById('view');
    try { await Views[route](view, decodeURIComponent(param)); }
    catch (e) { view.innerHTML = '<div class="panel"><p class="err">' + UI.esc(e.message) + '</p></div>'; }
    window.scrollTo(0, same ? keepY : 0);
  }
  App.render = render;
  window.addEventListener('hashchange', render);
  render();
})();
