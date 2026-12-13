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

if (typeof module !== 'undefined') module.exports = { LETTER_TAGS, buildLetterData };
