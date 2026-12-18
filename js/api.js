// One entry point for every server call: the demo API in the browser, or Apps Script over HTTPS.
// Reads (lists, student pages, the courses sheet, settings) are answered from the browser's copy of the data
// (App.db, loaded once at login).
// Saves are applied to that copy at once with the same rules the server runs (core/actions.js), so the screen
// never waits; they then go to the server one after another in the background. The server's answer carries the
// saved rows, which replace the browser's. If the server refuses a save (a colleague changed the record first),
// the pending saves are dropped, the reason is shown and the page returns to the server's copy. Without a
// connection the save is retried until it gets through.
var Api = (function () {
  var KEY = 'gs_session', mem = null;
  var LOCAL_READS = { bootstrap: 1, listStudents: 1, getStudent: 1, courseSheet: 1, startup: 1 };
  var INSTANT = { updateStudent: 'تعديل البيانات', saveCourses: 'نتائج الكورسات', saveExam: 'الامتحان الشامل', saveResearch: 'مرحلة البحث',
    addExtension: 'التمديد', addEvent: 'تغيير الحالة', logLetter: 'تسجيل الكتاب', setLetterNo: 'رقم الكتاب', updateLetterType: 'إعدادات الكتاب', deleteLetterType: 'حذف الكتاب',
    setTemplateTags: 'حقول القوالب', createStudent: 'إضافة الطالب', setSetting: 'الإعدادات',
    saveCommittee: 'لجنة المناقشة', saveDefense: 'ملف المناقشة', saveExaminer: 'قاعدة الأساتذة', deleteExaminer: 'حذف الأستاذ', importExaminers: 'استيراد الأساتذة' };
  function session() { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null') || mem; } catch (e) { return mem; } }
  function setSession(s) { mem = s || null; try { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY); } catch (e) {} }
  function b64ToBuf(b64) { var s = atob(b64), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }
  var clone = function (x) { return JSON.parse(JSON.stringify(x === undefined ? null : x)); };

  async function call(action, data) {
    if (LOCAL_READS[action] && window.App && App.db) return App.readLocal(action, data || {});
    if (action === 'getTemplate') return Templates.get(data.letterType);
    if (INSTANT[action] && window.App && App.db) return instant(action, data || {});
    var r = await callServer(action, data);
    // An uploaded template is kept here at once, so the next letter of that type needs no download.
    if ((action === 'saveTemplate' || action === 'addLetterType') && r && data.data) await Templates.remember(r.name, r.template_file_id, r.stamp, b64ToBuf(data.data));
    return r;
  }

  // The request itself. skipIds: students with later saves still waiting here, whose rows in this browser are newer.
  async function send(action, data, skipIds) {
    var s = session(), out;
    if (APP_CONFIG.DEMO) out = await MockApi.call(action, data || {}, s && s.user);
    else {
      try {
        var res = await fetch(APP_CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: action, token: s && s.token, data: data || {} }) });
        out = await res.json();
      } catch (e) {
        var x = new Error(/ضع_المعرّف/.test(APP_CONFIG.API_URL) ? 'لم يُكتب رابط الخادم في الملف js/config.js بعد'
          : 'تعذر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة');
        x.offline = !/ضع_المعرّف/.test(APP_CONFIG.API_URL); throw x;
      }
    }
    if (!out.ok) {
      if (out.error === 'انتهت الجلسة') { setSession(null); if (window.App) App.db = null; location.hash = '#login'; }
      throw new Error(out.error || 'حدث خطأ غير متوقع');
    }
    var fresh = out.fresh;
    // Which students still have later saves waiting is decided now, when the answer arrives (not when it was sent):
    // a save made meanwhile on the same student must not be hidden by this older answer.
    if (typeof skipIds === 'function') skipIds = skipIds();
    if (fresh && window.App && App.db) {
      var keep = fresh.students && skipIds ? Object.assign({}, fresh, { students: fresh.students.filter(function (f) { return !skipIds[f.id]; }) }) : fresh;
      // examiners added or edited by saves still waiting here stay as this browser has them (the answer predates them)
      var waitEx = typeof skipIds === 'object' && skipIds ? pendingExaminers() : {}, localEx = App.db.examiners || [];
      App.saves = (App.saves || 0) + 1; applyFresh(App.db, keep);
      if (keep.config && keep.config.examiners && Object.keys(waitEx).length) localEx.forEach(function (e) {
        if (!waitEx[e.id]) return;
        var i = App.db.examiners.map(function (x) { return x.id; }).indexOf(e.id);
        if (i >= 0) App.db.examiners[i] = e; else App.db.examiners.push(e);
      });
      App.rows = null; App.boot = App.computeBoot();
    }
    return { data: out.data, fresh: fresh };
  }
  async function callServer(action, data) { return (await send(action, data)).data; }

  // ---- saves without waiting ----
  var queue = [], running = false, offline = false, stampMap = {}, idMap = {}, doneAt = 0, waiters = [];
  function idsOf(a, result) {
    var ids = {};
    [a.student_id, a.id, result && result.id].forEach(function (x) { if (x) ids[x] = 1; });
    (a.items || []).forEach(function (it) { if (it.student_id) ids[it.student_id] = 1; });
    return Object.keys(ids);
  }
  // The version stamps this browser gave the student's rows; the server's answer tells the stamps it gave them.
  function stampsOf(id) {
    var s = App.db.students.filter(function (x) { return x.id === id; })[0], r = App.db.research.filter(function (x) { return x.student_id === id; })[0];
    return { s: s && s.updated_at, r: r && r.updated_at };
  }
  function instant(action, data) {
    // A form opened before the server answered an earlier save still holds this browser's stamp for the record.
    data = clone(data); while (data.baseUpdatedAt && stampMap[data.baseUpdatedAt]) data.baseUpdatedAt = stampMap[data.baseUpdatedAt];
    var result = App.Local[action](App.db, clone(data), App.ctx()); // the same rules as the server: a mistake shows at once
    var w = { action: action, data: clone(data), local: {}, localId: action === 'createStudent' && result ? result.id : '' };
    idsOf(data, result).forEach(function (id) { w.local[id] = stampsOf(id); });
    App.rows = null; App.boot = App.computeBoot();
    queue.push(w); notify(); run();
    return Promise.resolve(clone(result));
  }
  function pendingExaminers() {
    var ids = {};
    queue.slice(1).forEach(function (q) {
      if (q.action === 'saveExaminer') ids[q.data.id || q.data.new_id] = 1;
      if (q.action === 'importExaminers') (q.data.rows || []).forEach(function (r) { ids[r.new_id] = 1; });
    });
    return ids;
  }
  // A save queued before an earlier one was answered still carries this browser's stamps and new-student numbers.
  function remap(w) {
    var d = w.data;
    while (d.baseUpdatedAt && stampMap[d.baseUpdatedAt]) d.baseUpdatedAt = stampMap[d.baseUpdatedAt];
    ['student_id', 'id'].forEach(function (k) { if (d[k] && idMap[d[k]]) d[k] = idMap[d[k]]; });
    (d.items || []).forEach(function (it) { if (idMap[it.student_id]) it.student_id = idMap[it.student_id]; });
  }
  function learn(w, out) {
    (out.fresh && out.fresh.students || []).forEach(function (f) {
      var L = w.local[f.id] || {}, s = (f.records.students || [])[0], r = (f.records.research || [])[0];
      if (L.s && s && s.updated_at && L.s !== s.updated_at) stampMap[L.s] = s.updated_at;
      if (L.r && r && r.updated_at && L.r !== r.updated_at) stampMap[L.r] = r.updated_at;
    });
    // A colleague added a student meanwhile, so the server gave this one another number.
    var sid = out.data && out.data.id;
    if (w.localId && sid && sid !== w.localId) {
      idMap[w.localId] = sid;
      ['students'].concat(RELATED_SHEETS).forEach(function (k) {
        App.db[k] = App.db[k].filter(function (x) { return (k === 'students' ? x.id : x.student_id) !== w.localId; });
      });
      App.rows = null; App.boot = App.computeBoot();
      if (location.hash === '#student-' + w.localId) location.replace('#student-' + sid);
    }
  }
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function run() {
    if (running) return; running = true;
    var tries = 0;
    while (queue.length) {
      var w = queue[0];
      var later = function () { var ids = {}; queue.slice(1).forEach(function (q) { Object.keys(q.local).forEach(function (id) { ids[id] = 1; }); }); return ids; };
      remap(w);
      try { var out = await send(w.action, w.data, later); }
      catch (e) {
        if (e.offline) { offline = true; notify(); await sleep(Math.min(30000, 2000 * Math.pow(2, tries++))); continue; }
        running = false; return fail(w, e);
      }
      tries = 0; offline = false; learn(w, out); queue.shift(); notify();
    }
    running = false; doneAt = Date.now(); notify();
    waiters.splice(0).forEach(function (f) { f(); });
  }
  function fail(w, e) {
    var dropped = queue.length - 1; queue = []; offline = false; notify();
    waiters.splice(0).forEach(function (f) { f(); });
    var what = '«' + INSTANT[w.action] + '»', more = dropped ? '، ولم يُحفظ بعده ' + (dropped === 1 ? 'تغيير واحد' : dropped + ' تغييرات') : '';
    var msg = /زميلك/.test(e.message) ? 'لم يُحفظ ' + what + ' لأن زميلاً عدّل السجل نفسه قبل قليل' + more + '. عُرضت النسخة الأحدث، أعد تعديلك.'
      : /انتهت الجلسة/.test(e.message) ? 'انتهت الجلسة قبل حفظ ' + what + more + '. سجّل الدخول وأعده.'
      : 'لم يُحفظ ' + what + ': ' + e.message + more + '. عُرضت آخر نسخة محفوظة.';
    UI.toast(msg, true, 12000);
    if (!/انتهت الجلسة/.test(e.message) && App.revert) App.revert();
  }
  // The little line in the header: saving, no connection, saved.
  function notify() {
    var el = document.getElementById('saving'); if (!el) return;
    var n = queue.length;
    if (n) { el.hidden = false; el.className = 'saving' + (offline ? ' off' : ' on');
      el.innerHTML = offline ? Icon('alert', 16) + 'لا يوجد اتصال، سيُحفظ تلقائياً عند عودته' + (n > 1 ? ' (' + n + ')' : '') : '<i class="spin"></i>جاري الحفظ…'; }
    else if (doneAt && Date.now() - doneAt < 2500) { el.hidden = false; el.className = 'saving ok'; el.innerHTML = Icon('check', 16) + 'تم الحفظ';
      setTimeout(notify, 2600); }
    else el.hidden = true;
  }
  window.addEventListener('beforeunload', function (e) { if (queue.length) { e.preventDefault(); e.returnValue = ''; } });
  function pending() { return queue.length; }
  function drained() { return queue.length ? new Promise(function (r) { waiters.push(r); }) : Promise.resolve(); }
  return { call: call, server: callServer, session: session, setSession: setSession, pending: pending, drained: drained, notify: notify };
})();
