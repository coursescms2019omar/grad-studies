// Small UI helpers shared by all views.
var UI = (function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(iso) { if (!iso) return '—'; if (!/^\d{4}-\d{2}-\d{2}/.test(String(iso))) return esc(iso); var p = String(iso).slice(0, 10).split('-'); return (+p[2]) + '/' + (+p[1]) + '/' + p[0]; }
  function days(a, b) { var x = a.split('-'), y = b.split('-'); return Math.round((Date.UTC(y[0], y[1] - 1, y[2]) - Date.UTC(x[0], x[1] - 1, x[2])) / 864e5); }
  function toast(msg, bad) {
    var t = document.createElement('div'); t.textContent = msg; if (bad) t.className = 'bad';
    document.getElementById('toast').appendChild(t); setTimeout(function () { t.remove(); }, bad ? 6000 : 3500);
  }
  function modal(title, bodyHtml, actions) {
    var root = document.getElementById('modal-root');
    root.innerHTML = '<div class="veil"><form class="dialog" novalidate><h2>' + esc(title) + '</h2>' + bodyHtml +
      '<p class="err" data-err></p><div class="row">' + actions.map(function (a, i) {
        return '<button type="' + (i === 0 ? 'submit' : 'button') + '" class="btn ' + (a.cls || '') + '" data-i="' + i + '">' + esc(a.label) + '</button>'; }).join('') +
      '</div></form></div>';
    var form = root.querySelector('form'), close = function () { root.innerHTML = ''; };
    var run = async function (i) {
      var a = actions[i]; if (!a.onClick) return close();
      try { var r = await a.onClick(form); if (r !== false) close(); } catch (e) { form.querySelector('[data-err]').textContent = e.message; }
    };
    form.addEventListener('submit', function (e) { e.preventDefault(); run(0); });
    form.querySelectorAll('button[type=button]').forEach(function (b) { b.onclick = function () { run(+b.dataset.i); }; });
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
  return { esc: esc, fmt: fmt, days: days, toast: toast, modal: modal, pill: pill, remaining: remaining, bar: bar, remHtml: remHtml,
    options: options, saveFile: saveFile, formData: formData, months: months, bufToB64: bufToB64 };
})();
