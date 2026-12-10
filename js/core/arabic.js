// Arabic name normalisation for search and duplicate detection.
function normalizeArabic(s) {
  return String(s == null ? '' : s)
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ').trim();
}

function matchesSearch(name, query) {
  var n = ' ' + normalizeArabic(name) + ' ';
  return normalizeArabic(query).split(' ').filter(Boolean).every(function (w) { return n.indexOf(w) >= 0; });
}

function duplicateLevel(a, b) {
  var na = normalizeArabic(a.name), nb = normalizeArabic(b.name);
  if (na === nb && a.dept === b.dept && a.degree === b.degree && a.admit_year === b.admit_year) return 'exact';
  if (na.split(' ').slice(0, 3).join(' ') === nb.split(' ').slice(0, 3).join(' ')) return 'possible';
  return 'none';
}

if (typeof module !== 'undefined') module.exports = { normalizeArabic, matchesSearch, duplicateLevel };
