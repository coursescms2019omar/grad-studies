// Date helpers on 'YYYY-MM-DD' strings (calendar arithmetic in UTC, no time zones).
function _parts(iso) { var p = String(iso).split('-'); return [Number(p[0]), Number(p[1]), Number(p[2])]; }
function _fmt(y, m, d) { return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
function _lastDay(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

function addMonths(iso, n) {
  var p = _parts(iso), total = p[0] * 12 + (p[1] - 1) + Number(n);
  var y = Math.floor(total / 12), m = total - y * 12 + 1;
  return _fmt(y, m, Math.min(p[2], _lastDay(y, m)));
}

function addYears(iso, n) { return addMonths(iso, 12 * Number(n)); }

function _days(fromIso, toIso) {
  var a = _parts(fromIso), b = _parts(toIso);
  return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 864e5);
}

function diffMonthsDays(fromIso, toIso) {
  if (toIso < fromIso) {
    var r = diffMonthsDays(toIso, fromIso);
    return { months: -r.months, days: -r.days, totalDays: -r.totalDays };
  }
  var months = 0;
  while (addMonths(fromIso, months + 1) <= toIso) months++;
  return { months: months, days: _days(addMonths(fromIso, months), toIso), totalDays: _days(fromIso, toIso) };
}

function todayBaghdad(now) {
  var t = (now || new Date()).getTime() + 3 * 3600e3; // Asia/Baghdad = UTC+3, no DST
  return new Date(t).toISOString().slice(0, 10);
}

if (typeof module !== 'undefined') module.exports = { addMonths, addYears, diffMonthsDays, todayBaghdad };
