// Placeholder values for the support-letter templates («…» tags).
var _STAGE_PHRASE = { 'مرحلة الكورسات': 'مرحلة الكورسات', 'عائد بالاستمرارية': 'مرحلة الكورسات',
  'الامتحان الشامل': 'مرحلة الامتحان الشامل', 'مرحلة البحث': 'المرحلة البحثية' };

function _dmy(iso) { if (!iso) return ''; var p = String(iso).slice(0, 10).split('-'); return (+p[2]) + '/' + (+p[1]) + '/' + p[0]; }

var LETTER_TAGS = ['اسم_الطالب', 'القسم', 'الشهادة', 'الشهادة_الكاملة', 'التخصص_الدقيق', 'سنة_القبول', 'عنوان_البحث', 'اسم_المشرف',
  'تاريخ_المناقشة', 'معدل_الكورسات', 'درجة_المناقشة', 'المعدل_النهائي', 'لغة_الكتابة', 'السيد_السيدة', 'الطالب_الطالبة', 'هو_هي', 'أحد_إحدى', 'زود_زودت', 'طلبه_طلبها', 'مستمر_مستمرة',
  'له_لها', 'رسالة_أطروحة', 'رسالته_أطروحتها', 'الشهادة_معرفة', 'طالب_طالبة', 'الرسالة_الأطروحة', 'اجرى_اجرت', 'اكمل_اكملت', 'ه_ها',
  'مقبول_مقبولة', 'للطالب_للطالبة', 'طلبه_زود', 'هو_أحد', 'دراسته_دراستها', 'المرحلة', 'العام_الدراسي', 'الجهة', 'تاريخ_اليوم', 'اسم_الموظف'];

function buildLetterData(student, research, settings, extras, recipient, userName, todayIso) {
  research = research || {};
  if (!student.gender) throw new Error('لا يمكن إصدار كتاب: الجنس غير مسجل');
  var f = student.gender === 'أنثى', phd = student.degree === 'دكتوراه';
  var spec = student.spec_exact || student.spec_general || student.dept || '';
  var pattern = settings['full_degree_' + student.degree] || '{الشهادة} في {التخصص}';
  var data = {
    'اسم_الطالب': student.name, 'القسم': student.dept, 'الشهادة': student.degree,
    'الشهادة_الكاملة': pattern.replace('{الشهادة}', student.degree).replace('{التخصص}', spec),
    'التخصص_الدقيق': spec, 'سنة_القبول': student.admit_year || '',
    'عنوان_البحث': research.new_title || research.title || '', 'اسم_المشرف': research.supervisor || '',
    'تاريخ_المناقشة': _dmy(research.defense_date), 'معدل_الكورسات': research.courses_avg || '', 'درجة_المناقشة': research.defense_grade || '', 'المعدل_النهائي': research.final_grade || '', 'لغة_الكتابة': student.thesis_lang === 'إنجليزية' ? 'الإنجليزية' : 'العربية',
    'السيد_السيدة': f ? 'السيدة' : 'السيد', 'الطالب_الطالبة': f ? 'الطالبة' : 'الطالب', 'هو_هي': f ? 'هي' : 'هو',
    'أحد_إحدى': f ? 'إحدى' : 'أحد', 'زود_زودت': f ? 'زُوِّدت' : 'زُوِّد', 'طلبه_طلبها': f ? 'طلبها' : 'طلبه',
    'مستمر_مستمرة': f ? 'مستمرة' : 'مستمر', 'له_لها': f ? 'لها' : 'له',
    'رسالة_أطروحة': phd ? 'أطروحة' : 'رسالة',
    'رسالته_أطروحتها': (phd ? 'أطروحت' : 'رسالت') + (f ? 'ها' : 'ه'),
    'الشهادة_معرفة': student.degree === 'دبلوم عالي' ? 'الدبلوم العالي' : 'ال' + student.degree, 'طالب_طالبة': f ? 'طالبة' : 'طالب', 'للطالب_للطالبة': f ? 'للطالبة' : 'للطالب',
    'الرسالة_الأطروحة': phd ? 'الأطروحة' : 'الرسالة', 'اجرى_اجرت': f ? 'اجرت' : 'اجرى', 'اكمل_اكملت': f ? 'اكملت' : 'اكمل',
    'ه_ها': f ? 'ها' : 'ه', 'مقبول_مقبولة': f ? 'مقبولة' : 'مقبول',
    'طلبه_زود': f ? 'طلبها زُوِّدت' : 'طلبه زُوِّد', 'هو_أحد': f ? 'هي إحدى' : 'هو أحد', 'دراسته_دراستها': f ? 'دراستها' : 'دراسته',
    'المرحلة': _STAGE_PHRASE[student.status] || '', 'العام_الدراسي': settings.academic_year || '',
    'الجهة': recipient || '', 'تاريخ_اليوم': _dmy(todayIso), 'اسم_الموظف': userName || ''
  };
  Object.keys(extras || {}).forEach(function (k) { data[k] = extras[k]; });
  return data;
}

// ---- The administrative order forming a defense committee (the unit's three forms: diploma, master, PhD) ----
var _AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
var _AR_HOURS = { 7: 'السابعة', 8: 'الثامنة', 9: 'التاسعة', 10: 'العاشرة', 11: 'الحادية عشرة', 12: 'الثانية عشرة', 13: 'الواحدة', 14: 'الثانية', 15: 'الثالثة', 16: 'الرابعة', 17: 'الخامسة' };
// «09:00» → «التاسعة صباحاً», as the forms write the hour.
function timeWords(hhmm) {
  var m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || '')); if (!m) return '';
  var h = +m[1], mi = +m[2], part = '';
  if (mi === 45) { h += 1; part = ' إلا ربعاً'; } else if (mi === 30) part = ' والنصف'; else if (mi === 15) part = ' والربع'; else if (mi) part = ' و' + mi + ' دقيقة';
  var when = h < 12 ? 'صباحاً' : h === 12 ? 'ظهراً' : h < 17 ? 'بعد الظهر' : 'مساءً';
  return (_AR_HOURS[h] || String(h)) + part + ' ' + when;
}
function arabicDay(iso) { return iso ? _AR_DAYS[new Date(String(iso).slice(0, 10) + 'T12:00:00Z').getUTCDay()] : ''; }
var _OUR_COLLEGE = 'كلية علوم الحاسوب والرياضيات';
// opts: { writer, dean, today }. Missing values print as dots, to be filled by hand on the draft.
function buildOrderData(student, research, committee, examiners, opts) {
  var r = research || {}, f = student.gender === 'أنثى', o = opts || {}, gap = '……';
  var ex = function (id) { return (examiners || []).filter(function (e) { return e.id === id; })[0] || {}; };
  var rows = (committee || []).filter(function (c) { return c.kind === 'مناقشة'; }).sort(function (a, b) { return a.ord - b.ord; });
  var members = rows.map(function (c, i) {
    var e = ex(c.examiner_id), name = String(e.name || '');
    if (e.degree === 'دكتوراه' && !/^\s*(أ\.?\s*)?د\./.test(name)) name = 'د. ' + name;
    return { 'ت': i + 1, 'الاسم': name, 'اللقب': e.title || '', 'التخصص': e.specialty || '', 'مكان_العمل': e.workplace || '', 'العضوية': c.role };
  });
  var outside = [];
  members.forEach(function (m) { var w = m['مكان_العمل']; if (w && w.indexOf(_OUR_COLLEGE) < 0 && outside.indexOf(w) < 0) outside.push(w); });
  var dip = student.degree === 'دبلوم عالي';
  return {
    'القسم_الكامل': 'قسم ' + (student.dept || ''), 'رقم_كتاب_القسم': r.dept_letter_no || gap, 'تاريخ_كتاب_القسم': _dmy(r.dept_letter_date) || gap,
    'طالب_طالبة': f ? 'طالبة' : 'طالب', 'الطالب_الطالبة': f ? 'الطالبة' : 'الطالب', 'مقبول_مقبولة': f ? 'مقبولة' : 'مقبول', 'لرسالته_لرسالتها': f ? 'لرسالتها' : 'لرسالته',
    'اسم_الطالب': student.name || '', 'عنوان_البحث': r.new_title || r.title || gap,
    'ساعة_المناقشة': timeWords(r.defense_time) || gap, 'يوم_المناقشة': arabicDay(r.defense_date) || gap, 'تاريخ_المناقشة': _dmy(r.defense_date) || gap,
    'القاعة': r.defense_hall || 'قاعة المناقشة في الكلية', 'سنة_القبول': student.admit_year || gap,
    'لغة_الرسالة': student.thesis_lang === 'إنجليزية' ? 'الانكليزية' : 'العربية',
    'جملة_التقويم': dip ? 'وقد قيمت لغويّاً من قبل ' + (r.lang_evaluator || gap) : 'وقد قيمت علمياً من قبل ' + (r.sci_evaluator || gap),
    'الأعضاء': members, 'جهات_خارجية': outside.map(function (w) { return { 'الجهة': w }; }),
    'اسم_العميد': o.dean || '', 'اسم_الموظف': o.writer || '', 'رقم_الأمر': r.defense_order || '',
    'تاريخ_الأمر': r.defense_order_date ? _dmy(r.defense_order_date) : '/    /' + String(o.today || '').slice(0, 4)
  };
}

if (typeof module !== 'undefined') module.exports = { LETTER_TAGS, buildLetterData, buildOrderData, timeWords, arabicDay };
