// Home-page alert lists. rows: [{student, timeline, research, extensions}]
var _TRACKED = (typeof require !== 'undefined' && typeof module !== 'undefined') ? require('./timeline.js').TRACKED_STATUSES : TRACKED_STATUSES;

function computeAlerts(rows, todayIso) {
  var out = { red: [], expired: [], continuityNoExt: [], ministerException: [], defenseAfterEnd: [], englishNoLetter: [] };
  rows.forEach(function (r) {
    var s = r.student, t = r.timeline, res = r.research || {};
    var item = { id: s.id, name: s.name, dept: s.dept, degree: s.degree, currentEnd: t.currentEnd, remaining: t.remaining };
    var tracked = _TRACKED.indexOf(s.status) >= 0;
    if (t.color === 'red') out.red.push(item);
    if (t.color === 'expired') out.expired.push(item);
    if (tracked && s.continuity === 'نعم') {
      var since = String(s.continuity_order_date || '');
      var hasExt = (r.extensions || []).some(function (e) { return String(e.entered_at || '').slice(0, 10) >= since; });
      if (!hasExt) out.continuityNoExt.push(item);
    }
    if (tracked && t.needsMinisterException) out.ministerException.push(item);
    if (tracked && res.defense_date && t.currentEnd && res.defense_date > t.currentEnd) out.defenseAfterEnd.push(item);
    if (s.thesis_lang === 'إنجليزية' && !res.english_letter_no && (t.color === 'red' || t.color === 'yellow')) out.englishNoLetter.push(item);
  });
  return out;
}

if (typeof module !== 'undefined') module.exports = { computeAlerts };
