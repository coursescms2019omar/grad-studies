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

// Research steps open only when what comes before is passed: the courses, and for a PhD the comprehensive exam too.
// Decided from the records, not the status, so a student postponed or terminated during the courses stays closed.
function researchClosedReason(student, courses, exams) {
  var phd = student.degree === 'دكتوراه';
  if (!_coursesPassed(courses)) return 'تُفتح خطوات البحث بعد اجتياز الكورسات' + (phd ? ' والامتحان الشامل' : '');
  if (phd && !(exams || []).some(function (e) { return e.result === 'ناجح'; })) return 'تُفتح خطوات البحث بعد النجاح في الامتحان الشامل';
  return null;
}

function researchStepRules(student, research, todayIso) {
  research = research || {};
  var english = student.thesis_lang === 'إنجليزية', r = research;
  var steps = [1, 2, 3, 4, 5, 6, 7].filter(function (n) {
    if (n === 3) return english;
    if (n === 5) return student.degree !== 'دبلوم عالي';
    return true;
  });
  // Each step waits for the one before it (the server refuses the same): the title and supervisor first, the language
  // evaluation before the scientific one, the graduation order after the defense has been held.
  var first = r.title && r.supervisor ? null : 'سجّل العنوان والمشرف أولاً', blocked = {};
  [2, 3, 4, 5, 7].forEach(function (n) { if (first) blocked[n] = first; });
  if (!blocked[4] && english && !r.english_letter_no) blocked[4] = 'يجب تسجيل كتاب الكتابة بالإنجليزية أولاً';
  if (!blocked[5] && !r.lang_delivery_date) blocked[5] = 'سجّل التسليم للمقيّم اللغوي أولاً';
  if (!blocked[7] && !(r.defense_date && (!todayIso || r.defense_date <= todayIso))) blocked[7] = 'يُسجَّل أمر التخرج بعد المناقشة';
  return { visibleSteps: steps, blocked: blocked,
    blockedStep4Reason: english && !research.english_letter_no ? 'يجب تسجيل كتاب الكتابة بالإنجليزية أولاً' : null };
}

if (typeof module !== 'undefined') module.exports = { deriveStatus, researchStepRules, researchClosedReason, MANUAL_STATUSES };
