// Student status derivation and research-step rules.
var MANUAL_STATUSES = ['مرقّن قيده', 'منسحب', 'منقول', 'مؤجل'];

function _coursesPassed(courses) {
  if (!courses || !courses.length) return false;
  var last = courses.reduce(function (a, b) { return Number(b.attempt) >= Number(a.attempt) ? b : a; });
  return (last.course1 === 'ناجح' && last.course2 === 'ناجح') || last.round2 === 'ناجح';
}

function deriveStatus(student, courses, exams, research, todayIso) {
  research = research || {};
  if (MANUAL_STATUSES.indexOf(student.status) >= 0) return student.status;
  // Graduated: the graduation order, or the final grade worked out after the defense.
  if (research.grad_order || research.final_grade) return 'خريج';
  if (research.defense_date && research.defense_date <= todayIso) return 'ناقش';
  if (_coursesPassed(courses)) {
    if (student.degree === 'دكتوراه' && !(exams || []).some(function (e) { return e.result === 'ناجح'; })) return 'الامتحان الشامل';
    return 'مرحلة البحث';
  }
  return student.continuity === 'نعم' ? 'عائد بالاستمرارية' : 'مرحلة الكورسات';
}

function researchStepRules(student, research) {
  research = research || {};
  var english = student.thesis_lang === 'إنجليزية';
  var steps = [1, 2, 3, 4, 5, 6, 7].filter(function (n) {
    if (n === 3) return english;
    if (n === 5) return student.degree !== 'دبلوم عالي';
    return true;
  });
  return { visibleSteps: steps,
    blockedStep4Reason: english && !research.english_letter_no ? 'يجب تسجيل كتاب الكتابة بالإنجليزية أولاً' : null };
}

if (typeof module !== 'undefined') module.exports = { deriveStatus, researchStepRules, MANUAL_STATUSES };
