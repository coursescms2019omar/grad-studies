// Word template fields: turns Word merge fields (MERGEFIELD) into «tags» and lists the tags a template uses.
// Works on the XML text of document/header/footer parts, so it runs the same in Node, Apps Script and the browser.
var OLD_FIELD_ALIASES = { std: 'الطالب_الطالبة', nm: 'اسم_الطالب', he: 'هو_أحد', dept: 'القسم', stage: 'المرحلة',
  contin: 'مستمر_مستمرة', prov: 'طلبه_زود', study: 'دراسته_دراستها' };
var FIELD_PARTS = /^word\/(document|header\d*|footer\d*)\.xml$/;
var _COMPLEX = /<w:r\b(?:(?!<w:r\b)[\s\S])*?<w:fldChar\b[^>]*w:fldCharType="begin"[\s\S]*?<w:fldChar\b[^>]*w:fldCharType="end"[^>]*?(?:\/>|>[\s\S]*?<\/w:fldChar>)\s*<\/w:r>/g;
var _SIMPLE = /<w:fldSimple\b[^>]*\bw:instr="([^"]*)"[^>]*?(?:\/>|>([\s\S]*?)<\/w:fldSimple>)/g;

function _fieldName(instr, aliases) {
  var m = /MERGEFIELD\s+"?([^\s"\\]+)"?/.exec(String(instr).replace(/&quot;/g, '"'));
  if (!m) return null;
  return (aliases && aliases[m[1]]) || m[1];
}
function _textRunProps(xml) {
  var m = /<w:r\b[^>]*>\s*(<w:rPr>[\s\S]*?<\/w:rPr>)?\s*<w:t\b/.exec(xml || '');
  return m && m[1] ? m[1] : '';
}
function _tagRun(rPr, name) { return '<w:r>' + rPr + '<w:t xml:space="preserve">«' + name + '»</w:t></w:r>'; }

function mergeFieldsToTags(xml, aliases) {
  var out = String(xml).replace(_COMPLEX, function (field) {
    var instr = '', re = /<w:instrText\b[^>]*>([^<]*)<\/w:instrText>/g, m;
    while ((m = re.exec(field))) instr += m[1];
    var name = _fieldName(instr, aliases);
    if (!name) return field;
    var sep = field.indexOf('w:fldCharType="separate"');
    var rPr = (sep >= 0 && _textRunProps(field.slice(field.indexOf('</w:r>', sep)))) || ((/<w:rPr>[\s\S]*?<\/w:rPr>/.exec(field) || [''])[0]);
    return _tagRun(rPr, name);
  });
  return out.replace(_SIMPLE, function (field, instr, inner) {
    var name = _fieldName(instr, aliases);
    return name ? _tagRun(_textRunProps(inner), name) : field;
  });
}

function templateTags(xml) {
  var text = String(xml).replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, ''), seen = [], re = /«([^»\n]+)»/g, m;
  while ((m = re.exec(text))) { var t = m[1].trim(); if (t && seen.indexOf(t) < 0) seen.push(t); }
  return seen;
}

function checkTags(tags, known, extraFields) {
  var extra = Array.isArray(extraFields) ? extraFields : String(extraFields || '').split(/[،,]/).map(function (x) { return x.trim().replace(/\s+/g, '_'); }).filter(Boolean);
  var ok = [], bad = [];
  tags.forEach(function (t) { (known.indexOf(t) >= 0 || extra.indexOf(t) >= 0 ? ok : bad).push(t); });
  return { known: ok, unknown: bad };
}

function prepareZip(zip, aliases) {
  Object.keys(zip.files).forEach(function (name) {
    if (FIELD_PARTS.test(name)) zip.file(name, mergeFieldsToTags(zip.file(name).asText(), aliases));
  });
  return zip;
}

function zipTags(zip, aliases) {
  var all = [];
  Object.keys(zip.files).sort().forEach(function (name) {
    if (FIELD_PARTS.test(name)) templateTags(mergeFieldsToTags(zip.file(name).asText(), aliases)).forEach(function (t) { if (all.indexOf(t) < 0) all.push(t); });
  });
  return all;
}

if (typeof module !== 'undefined') module.exports = { mergeFieldsToTags, templateTags, checkTags, prepareZip, zipTags, OLD_FIELD_ALIASES };
