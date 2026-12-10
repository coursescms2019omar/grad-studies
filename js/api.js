// One entry point for every server call: the demo API in the browser, or Apps Script over HTTPS.
// Reads (lists, student pages, the courses sheet, settings) are answered from the browser's copy of the data
// (App.db, loaded once at login); saves go to the server, which sends back the fresh rows to merge in.
var Api = (function () {
  var KEY = 'gs_session', mem = null;
  var LOCAL_READS = { bootstrap: 1, listStudents: 1, getStudent: 1, courseSheet: 1, startup: 1 };
  function session() { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null') || mem; } catch (e) { return mem; } }
  function setSession(s) { mem = s || null; try { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY); } catch (e) {} }
  function b64ToBuf(b64) { var s = atob(b64), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }
  var TPL = {};
  function tplKey(name) {
    var t = (window.App && App.boot && App.boot.letterTypes || []).filter(function (x) { return x.name === name; })[0] || {};
    return name + '|' + (t.template_file_id || '') + '|' + (t.template_updated_at || '');
  }
  async function call(action, data) {
    if (LOCAL_READS[action] && window.App && App.db) return App.readLocal(action, data || {});
    if (action === 'getTemplate') {
      var k = tplKey(data.letterType);
      if (!TPL[k]) TPL[k] = callServer(action, data).catch(function (e) { delete TPL[k]; throw e; });
      return (await TPL[k]).slice(0);
    }
    try { return await callServer(action, data); }
    catch (e) {
      if (/زميلك/.test(e.message) && window.App && App.refreshData) { App.refreshData(); throw new Error('عدّل زميلك هذا السجل قبل قليل، وجُلبت آخر نسخة منه. افتح الصفحة من جديد وأعد تعديلك'); }
      throw e;
    }
  }
  async function callServer(action, data) {
    var s = session(), out;
    if (APP_CONFIG.DEMO) out = await MockApi.call(action, data || {}, s && s.user);
    else {
      try {
        var res = await fetch(APP_CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: action, token: s && s.token, data: data || {} }) });
        out = await res.json();
      } catch (e) {
        throw new Error(/ضع_المعرّف/.test(APP_CONFIG.API_URL) ? 'لم يُكتب رابط الخادم في الملف js/config.js بعد'
          : 'تعذر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة');
      }
    }
    if (!out.ok) {
      if (out.error === 'انتهت الجلسة') { setSession(null); if (window.App) App.db = null; location.hash = '#login'; }
      throw new Error(out.error || 'حدث خطأ غير متوقع');
    }
    if (out.fresh && window.App && App.db) { App.saves = (App.saves || 0) + 1; applyFresh(App.db, out.fresh); App.rows = null; App.boot = App.computeBoot(); }
    return action === 'getTemplate' && typeof out.data === 'string' ? b64ToBuf(out.data) : out.data;
  }
  return { call: call, session: session, setSession: setSession };
})();
