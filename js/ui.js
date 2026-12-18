// Small UI helpers shared by all views.
var UI = (function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Every date on screen reads from the right: day, then month, then year (2027/02/10 seen left to right).
  // A right-to-left mark after the day and the month keeps that order inside Arabic text and inside tables.
  var RLM = '\u200F';
  function fmt(iso) { if (!iso) return '—'; if (!/^\d{4}-\d{2}-\d{2}/.test(String(iso))) return esc(iso); var p = String(iso).slice(0, 10).split('-'); return p[2] + RLM + '/' + p[1] + RLM + '/' + p[0]; }
  var pad2 = function (n) { return String(n).padStart(2, '0'); };
  // «10/2/2027», «10-02-2027», «10022027» or Arabic-Indic digits -> «2027-02-10»; null when it is not a real date.
  function parseDmy(text) {
    var t = String(text || '').replace(/[\u200E\u200F]/g, '').replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); }).trim();
    var m = t.match(/^(\d{1,2})[\/\-.\s](\d{1,2})[\/\-.\s](\d{4})$/) || t.match(/^(\d{2})(\d{2})(\d{4})$/);
    if (!m) return null;
    var d = +m[1], mo = +m[2], y = +m[3], dt = new Date(Date.UTC(y, mo - 1, d));
    if (y < 1950 || y > 2100 || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return y + '-' + pad2(mo) + '-' + pad2(d);
  }
  // Each <input type=date> becomes a day/month/year text field with a calendar button. The date input keeps its
  // name and its yyyy-mm-dd value, so forms and the code that reads them stay as they are.
  var VALUE = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  function enhanceDate(n) {
    if (n.dataset.dmy) return; n.dataset.dmy = '1';
    var wrap = document.createElement('span'), t = document.createElement('input'), b = document.createElement('button');
    wrap.className = 'dfield'; n.parentNode.insertBefore(wrap, n);
    t.type = 'text'; t.setAttribute('data-dtext', ''); t.inputMode = 'numeric'; t.placeholder = 'يوم/شهر/سنة'; t.autocomplete = 'off'; t.maxLength = 12; t.dir = 'rtl';
    var lab = n.closest('label'); t.setAttribute('aria-label', ((lab && lab.firstChild && lab.firstChild.textContent) || 'التاريخ').replace(/\*/g, '').trim() + '، يوم/شهر/سنة');
    b.type = 'button'; b.className = 'dpick'; b.title = 'اختر من التقويم'; b.setAttribute('aria-label', 'اختر من التقويم'); b.innerHTML = Icon('calendar', 17);
    wrap.appendChild(t); wrap.appendChild(b); wrap.appendChild(n);
    n.tabIndex = -1; n.setAttribute('aria-hidden', 'true');
    var show = function () { var v = VALUE.get.call(n); t.value = v ? fmt(v) : ''; wrap.classList.remove('bad'); };
    Object.defineProperty(n, 'value', { configurable: true, get: function () { return VALUE.get.call(n); }, set: function (v) { VALUE.set.call(n, v); show(); } });
    var push = function (iso) {
      if (VALUE.get.call(n) === iso) return;
      VALUE.set.call(n, iso); n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true }));
    };
    t.addEventListener('input', function (e) {
      // Digits and slashes only; a slash is added after the day and the month, and a typed one is not doubled.
      // Each slash carries a right-to-left mark, so the day stays on the right while typing.
      var v = t.value.replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); }).replace(/[^\d\/]/g, '').replace(/\/{2,}/g, '/');
      if (!/^delete/.test(e.inputType || '') && /^(\d{2}|\d{1,2}\/\d{2})$/.test(v)) v += '/';
      v = v.slice(0, 10).split('/').join(RLM + '/');
      if (v !== t.value) t.value = v;
      var iso = parseDmy(t.value);
      wrap.classList.toggle('bad', t.value.length >= 8 && !iso);
      push(iso || '');
    });
    t.addEventListener('blur', function () { var iso = parseDmy(t.value); if (iso) t.value = fmt(iso); wrap.classList.toggle('bad', !!t.value.trim() && !iso); });
    b.addEventListener('click', function () { try { n.showPicker(); } catch (x) { t.focus(); } });
    n.addEventListener('change', function (e) { if (e.isTrusted) show(); });
    show();
  }
  function enhanceDates(root) { (root.querySelectorAll ? root.querySelectorAll('input[type=date]') : []).forEach(enhanceDate); if (root.matches && root.matches('input[type=date]')) enhanceDate(root); }
  new MutationObserver(function (list) { list.forEach(function (m) { m.addedNodes.forEach(function (nd) { if (nd.nodeType === 1) enhanceDates(nd); }); }); })
    .observe(document.body, { childList: true, subtree: true });
  function days(a, b) { var x = a.split('-'), y = b.split('-'); return Math.round((Date.UTC(y[0], y[1] - 1, y[2]) - Date.UTC(x[0], x[1] - 1, x[2])) / 864e5); }
  function toast(msg, bad, ms) {
    var t = document.createElement('div'); t.textContent = msg; if (bad) t.className = 'bad';
    document.getElementById('toast').appendChild(t); setTimeout(function () { t.remove(); }, ms || (bad ? 6000 : 3500));
  }
  function busy(b, on) {
    if (!b) return;
    if (on) { b.dataset.label = b.dataset.label || b.innerHTML; b.disabled = true; b.classList.add('busy'); b.innerHTML = '<i class="spin"></i>جاري الحفظ…'; }
    else if (b.dataset.label) { b.disabled = false; b.classList.remove('busy'); b.innerHTML = b.dataset.label; delete b.dataset.label; }
  }
  function modal(title, bodyHtml, actions) {
    var root = document.getElementById('modal-root');
    root.innerHTML = '<div class="veil"><form class="dialog" novalidate><h2>' + esc(title) + '</h2>' + bodyHtml +
      '<p class="err" data-err></p><div class="row acts">' + actions.map(function (a, i) {
        return '<button type="' + (i === 0 ? 'submit' : 'button') + '" class="btn ' + (a.cls || '') + '" data-i="' + i + '">' + esc(a.label) + '</button>'; }).join('') +
      '</div></form></div>';
    var form = root.querySelector('form'), close = function () { root.innerHTML = ''; };
    var run = async function (i) {
      var a = actions[i]; if (!a.onClick) return close();
      var b = form.querySelector('.acts > button[data-i="' + i + '"]'); if (b.disabled) return;
      var slow = setTimeout(function () { busy(b, true); }, 150); // only a save that waits for the server shows this
      try { var r = await a.onClick(form); if (r !== false) close(); } catch (e) { form.querySelector('[data-err]').textContent = e.message; }
      finally { clearTimeout(slow); busy(b, false); }
    };
    form.addEventListener('submit', function (e) { e.preventDefault(); run(0); });
    // only the dialog's own buttons (a button inside the body, such as a row's delete, is not one of them)
    form.querySelectorAll('.acts > button[type=button]').forEach(function (b) { b.onclick = function () { run(+b.dataset.i); }; });
    root.querySelector('.veil').addEventListener('click', function (e) { if (e.target.classList.contains('veil')) close(); });
    form.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); } });
    var first = form.querySelector('input,select,textarea'); if (first) first.focus();
    return form;
  }
  var PILL = { 'مرحلة الكورسات': '', 'الامتحان الشامل': '', 'مرحلة البحث': 'ok', 'عائد بالاستمرارية': 'warn', 'مؤجل': 'dead',
    'مرقّن قيده': 'bad', 'منسحب': 'dead', 'منقول': 'dead', 'ناقش': 'ok', 'خريج': 'ok' };
  function pill(status) { return '<span class="pill ' + (PILL[status] || '') + '">' + esc(status || '—') + '</span>'; }
  function remaining(t, student) {
    if (!t || !t.currentEnd) return '';
    if (t.color === 'paused') return 'مؤجل';
    if (t.color === 'none') return 'انتهى ' + fmt(t.currentEnd);
    var r = t.remaining;
    if (r.totalDays < 0) return 'انتهت منذ ' + (-r.totalDays) + ' يوماً';
    var m = r.months, d = r.days, parts = [];
    if (m) parts.push(m === 1 ? 'شهر' : m === 2 ? 'شهران' : m + (m <= 10 ? ' أشهر' : ' شهراً'));
    if (d || !m) parts.push(d === 1 ? 'يوم' : d === 2 ? 'يومان' : d + (d <= 10 ? ' أيام' : ' يوماً'));
    return 'بقي ' + parts.join(' و');
  }
  function bar(t, student, today) {
    if (!t || !t.currentEnd || !student.start_date) return '<div class="bar c-none"></div>';
    var total = Math.max(1, days(student.start_date, t.currentEnd)), done = Math.min(total, Math.max(0, days(student.start_date, today)));
    var ext = t.extMonths ? (days(t.originalEnd, t.currentEnd) / total) * 100 : 0;
    return '<div class="bar c-' + t.color + '" title="' + esc(remaining(t, student)) + '">' + (ext ? '<b style="width:' + ext.toFixed(1) + '%"></b>' : '') +
      '<i style="width:' + (done / total * 100).toFixed(1) + '%"></i></div>';
  }
  function remHtml(t, student) { return '<span class="rem c-' + (t ? t.color : 'none') + '">' + (t && t.color === 'red' ? Icon('bell', 14) : '') + esc(remaining(t, student)) + '</span>'; }
  function options(list, selected, blank) {
    return (blank !== undefined ? '<option value="">' + esc(blank) + '</option>' : '') + list.map(function (v) {
      return '<option' + (v === selected ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('');
  }
  var dl = null, inArtifact = !!(window.claude && window.claude.use);
  if (inArtifact) window.claude.use('downloads').then(function (x) { dl = x; }).catch(function () {});
  async function saveFile(filename, blob) {
    if (dl) { await dl.save({ filename: filename, data: blob }); return; }
    if (inArtifact) throw new Error('التنزيل غير متاح في هذه المعاينة؛ افتح الصفحة بحجمها الكامل وجرّب مرة أخرى');
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function months(n) { n = Number(n) || 0; return n === 1 ? 'شهر واحد' : n === 2 ? 'شهران' : n <= 10 ? n + ' أشهر' : n + ' شهراً'; }
  function bufToB64(buf) { var b = new Uint8Array(buf), out = ''; for (var i = 0; i < b.length; i += 0x8000) out += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(out); }
  function formData(form) { var o = {}; new FormData(form).forEach(function (v, k) { o[k] = String(v).trim(); }); return o; }
  return { esc: esc, fmt: fmt, parseDmy: parseDmy, busy: busy, days: days, toast: toast, modal: modal, pill: pill, remaining: remaining, bar: bar, remHtml: remHtml,
    options: options, saveFile: saveFile, formData: formData, months: months, bufToB64: bufToB64 };
})();
