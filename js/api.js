// One entry point for every server call: the demo API in the browser, or Apps Script over HTTPS.
var Api = (function () {
  var KEY = 'gs_session', mem = null;
  function session() { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null') || mem; } catch (e) { return mem; } }
  function setSession(s) { mem = s || null; try { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY); } catch (e) {} }
  function b64ToBuf(b64) { var s = atob(b64), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }
  async function call(action, data) {
    var s = session();
    if (APP_CONFIG.DEMO) return MockApi.call(action, data || {}, s && s.user);
    var res, out;
    try {
      res = await fetch(APP_CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: action, token: s && s.token, data: data || {} }) });
      out = await res.json();
    } catch (e) {
      throw new Error(/ضع_المعرّف/.test(APP_CONFIG.API_URL) ? 'لم يُكتب رابط الخادم في الملف js/config.js بعد'
        : 'تعذر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة');
    }
    if (!out.ok) {
      if (out.error === 'انتهت الجلسة') { setSession(null); location.hash = '#login'; }
      throw new Error(out.error || 'حدث خطأ غير متوقع');
    }
    return action === 'getTemplate' ? b64ToBuf(out.data) : out.data;
  }
  return { call: call, session: session, setSession: setSession };
})();
