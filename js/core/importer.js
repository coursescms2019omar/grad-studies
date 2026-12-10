// Excel import: header detection, value normalisation, validation, duplicate check.
var _IMP = (typeof require !== 'undefined' && typeof module !== 'undefined')
  ? Object.assign({}, require('./arabic.js'), require('./schema.gen.js'))
  : { normalizeArabic: normalizeArabic, duplicateLevel: duplicateLevel, SCHEMA: SCHEMA };

var _IMPORT_DEFAULT_HEADERS = { 'الاسم': 'name', 'اسم الام': 'mother', 'المباشرة': 'start_date' };
var _LIST_FIELDS = ['dept', 'degree', 'channel', 'gender'];

function _title(field) {
  var c = _IMP.SCHEMA.sheets.students.columns.filter(function (c) { return c[0] === field; })[0];
  return c ? c[1] : field;
}

function _headerLookup(synonyms) {
  var map = {};
  _IMP.SCHEMA.sheets.students.columns.forEach(function (c) { map[_IMP.normalizeArabic(c[1])] = c[0]; });
  Object.keys(_IMPORT_DEFAULT_HEADERS).forEach(function (k) { map[_IMP.normalizeArabic(k)] = _IMPORT_DEFAULT_HEADERS[k]; });
  (synonyms || []).forEach(function (s) { if (s.kind === 'عمود') map[_IMP.normalizeArabic(s.alias)] = s.field; });
  return map;
}

function mapHeaders(headerRow, synonyms) {
  var lookup = _headerLookup(synonyms), out = {};
  (headerRow || []).forEach(function (h, i) {
    var f = lookup[_IMP.normalizeArabic(h)];
    if (f) out[i] = f;
  });
  return out;
}

function findHeaderRow(rows2d) {
  for (var r = 0; r < Math.min(5, rows2d.length); r++) {
    var m = mapHeaders(rows2d[r] || [], []);
    if (Object.keys(m).some(function (k) { return m[k] === 'name'; })) return r;
    if ((rows2d[r] || []).some(function (h) { return _IMP.normalizeArabic(h).indexOf('الاسم') === 0; })) return r;
  }
  return -1;
}

function _isoOrNull(y, m, d) {
  var dt = new Date(Date.UTC(+y, +m - 1, +d));
  if (dt.getUTCFullYear() !== +y || dt.getUTCMonth() !== +m - 1 || dt.getUTCDate() !== +d) return null;
  return dt.toISOString().slice(0, 10);
}

function parseCellDate(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return v > 20000 ? new Date(Date.UTC(1899, 11, 30) + v * 864e5).toISOString().slice(0, 10) : null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  var s = String(v).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).trim().replace(/^\.+|\.+$/g, '').trim();
  var m = s.match(/(\d{4})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})/);
  if (m) return _isoOrNull(m[1], m[2], m[3]);
  m = s.match(/(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4})/);
  if (m) return _isoOrNull(m[3], m[2], m[1]);
  return null;
}

function _normValue(field, raw, synonyms, lists) {
  var n = _IMP.normalizeArabic(raw);
  var hit = (lists[field] || []).filter(function (v) { return _IMP.normalizeArabic(v) === n; })[0];
  if (hit) return hit;
  var syn = (synonyms || []).filter(function (s) { return s.kind === 'قيمة' && s.field === field && _IMP.normalizeArabic(s.alias) === n; })[0];
  return syn ? syn.canonical : null;
}

function _admitYear(raw, start) {
  var ys = String(raw || '').match(/\d{4}/g);
  if (ys && ys.length >= 2) { ys.sort(); return ys[0] + '/' + ys[1]; }
  if (!start) return '';
  var y = +start.slice(0, 4), m = +start.slice(5, 7);
  return m >= 7 ? y + '/' + (y + 1) : (y - 1) + '/' + y;
}

function buildPreview(rows2d, synonyms, existingStudents, lists) {
  var h = findHeaderRow(rows2d);
  if (h < 0) return [{ rowNumber: 0, data: {}, level: 'error', messages: ['لم يُعثر على صف العناوين في أول 5 صفوف'] }];
  var cols = mapHeaders(rows2d[h], synonyms), seen = (existingStudents || []).slice(), out = [];
  for (var r = h + 1; r < rows2d.length; r++) {
    var row = rows2d[r] || [], raw = {};
    Object.keys(cols).forEach(function (i) { raw[cols[i]] = row[i]; });
    if (!Object.keys(raw).some(function (k) { return String(raw[k] == null ? '' : raw[k]).trim(); })) continue;
    var errors = [], warns = [], data = {};
    Object.keys(raw).forEach(function (k) { data[k] = String(raw[k] == null ? '' : raw[k]).replace(/\s+/g, ' ').trim(); });
    _LIST_FIELDS.forEach(function (f) {
      if (!data[f]) return;
      var v = _normValue(f, data[f], synonyms, lists);
      if (v) data[f] = v; else errors.push('قيمة غير معروفة في «' + _title(f) + '»: ' + data[f]);
    });
    if (raw.start_date !== undefined && String(raw.start_date).trim()) {
      var d = parseCellDate(raw.start_date);
      if (d) data.start_date = d; else errors.push('تاريخ غير مفهوم: ' + raw.start_date);
    }
    data.admit_year = _admitYear(data.admit_year, data.start_date);
    ['spec_general', 'spec_exact'].forEach(function (f) { data[f] = String(data[f] || '').replace(/^علوم في\s*/, '') || data.dept || ''; });
    if (data.spec_exact) data.spec_exact = _normValue('spec_exact', data.spec_exact, synonyms, {}) || data.spec_exact;
    ['name', 'dept', 'degree', 'start_date'].forEach(function (f) { if (!data[f]) errors.push('حقل إلزامي ناقص: ' + _title(f)); });
    var missing = ['gender', 'mother'].filter(function (f) { return !data[f]; });
    if (missing.length) { warns.push('بيانات ناقصة: ' + missing.map(_title).join('، ')); data.incomplete = 'نعم'; }
    if (data.name) {
      var levels = seen.map(function (s) { return _IMP.duplicateLevel(data, s); });
      if (levels.indexOf('exact') >= 0) errors.push('مكرر مؤكد');
      else if (levels.indexOf('possible') >= 0) warns.push('ربما مكرر');
      seen.push(data);
    }
    out.push({ rowNumber: r + 1, data: data, level: errors.length ? 'error' : warns.length ? 'warn' : 'ok', messages: errors.concat(warns) });
  }
  return out;
}

if (typeof module !== 'undefined') module.exports = { findHeaderRow, mapHeaders, parseCellDate, buildPreview };
