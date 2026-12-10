// Study timeline: original end, extensions and postponements (applied in entry order), colour.
var _D = (typeof require !== 'undefined' && typeof module !== 'undefined') ? require('./dates.js')
  : { addMonths: addMonths, addYears: addYears, diffMonthsDays: diffMonthsDays };

var TRACKED_STATUSES = ['مرحلة الكورسات', 'الامتحان الشامل', 'مرحلة البحث', 'عائد بالاستمرارية'];

function _chain(student, extensions, events, settings) {
  var originalEnd = student.start_date ? _D.addYears(student.start_date, settings.years[student.degree]) : '';
  var items = [];
  (extensions || []).forEach(function (e) { items.push({ kind: 'ext', months: Number(e.months) || 0, at: String(e.entered_at || '') }); });
  (events || []).forEach(function (e) {
    var m = Number(e.postpone_months) || 0;
    if (m > 0) items.push({ kind: 'post', months: m, at: String(e.entered_at || '') });
  });
  items.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
  var end = originalEnd, extMonths = 0, postponeMonths = 0;
  items.forEach(function (it) {
    if (end) end = _D.addMonths(end, it.months);
    if (it.kind === 'ext') extMonths += it.months; else postponeMonths += it.months;
  });
  return { originalEnd: originalEnd, currentEnd: end, extMonths: extMonths, postponeMonths: postponeMonths };
}

function computeTimeline(student, extensions, events, settings, todayIso) {
  var c = _chain(student, extensions, events, settings);
  var remaining = c.currentEnd ? _D.diffMonthsDays(todayIso, c.currentEnd) : null;
  var color = 'none';
  if (student.status === 'مؤجل') color = 'paused';
  else if (TRACKED_STATUSES.indexOf(student.status) >= 0 && c.currentEnd) {
    if (c.currentEnd < todayIso) color = 'expired';
    else if (c.currentEnd < _D.addMonths(todayIso, settings.red_months)) color = 'red';
    else if (c.currentEnd < _D.addMonths(todayIso, settings.yellow_months)) color = 'yellow';
    else color = 'green';
  }
  return { originalEnd: c.originalEnd, currentEnd: c.currentEnd, extMonths: c.extMonths, postponeMonths: c.postponeMonths,
    needsMinisterException: c.extMonths > settings.minister_months, remaining: remaining, color: color };
}

function nextExtensionRange(student, extensions, events, months, settings) {
  var c = _chain(student, extensions, events, settings);
  return { from: c.currentEnd, to: _D.addMonths(c.currentEnd, months),
    needsMinisterException: c.extMonths + Number(months) > settings.minister_months };
}

if (typeof module !== 'undefined') module.exports = { computeTimeline, nextExtensionRange, TRACKED_STATUSES };
