// Letter templates: Omar's own Word files. Download, upload a new version (fields checked first), add a new letter type.
var TAG_GROUPS = [
  ['بيانات الطالب', ['اسم_الطالب', 'القسم', 'الشهادة', 'الشهادة_الكاملة', 'التخصص_الدقيق', 'سنة_القبول', 'المرحلة']],
  ['البحث', ['عنوان_البحث', 'اسم_المشرف', 'تاريخ_المناقشة', 'لغة_الكتابة']],
  ['الدرجات', ['معدل_الكورسات', 'درجة_المناقشة', 'المعدل_النهائي']],
  ['تتغير حسب الجنس', ['السيد_السيدة', 'الطالب_الطالبة', 'طالب_طالبة', 'للطالب_للطالبة', 'هو_هي', 'هو_أحد', 'أحد_إحدى', 'له_لها', 'ه_ها',
    'طلبه_طلبها', 'زود_زودت', 'طلبه_زود', 'دراسته_دراستها', 'مستمر_مستمرة', 'مقبول_مقبولة', 'اجرى_اجرت', 'اكمل_اكملت']],
  ['تتغير حسب الشهادة', ['رسالة_أطروحة', 'الرسالة_الأطروحة', 'رسالته_أطروحتها', 'الشهادة_معرفة']],
  ['عامة', ['الجهة', 'العام_الدراسي', 'تاريخ_اليوم', 'اسم_الموظف']]
];

Views.templates = async function (el) {
  var types = App.boot.letterTypes;
  el.innerHTML = '<div class="ph"><div><h1>قوالب الكتب</h1><p class="sub">القوالب ملفات Word تصمّمها أنت بالترويسة والشعار والصور كما تريد، وتضع معلومات الطالب في مواضعها. ' +
    'عند إصدار الكتاب لا يغيّر النظام في القالب إلا هذه المواضع.</p></div><button class="btn pri" id="t-new">' + Icon('plus', 17) + 'نوع كتاب جديد</button></div>' +
    '<div class="tpl-grid"><section class="tbl" id="t-list"><p class="empty" style="padding:16px">جاري فحص القوالب…</p></section>' +
    '<aside class="panel"><h2>الحقول المتاحة</h2><p class="small" style="margin:-6px 0 12px">اضغط على الحقل لنسخه، ثم الصقه في Word في الموضع الذي تريده.</p>' +
    TAG_GROUPS.map(function (g) { return '<div class="tg"><span class="small">' + g[0] + '</span><div class="chips">' + g[1].map(function (t) {
      return '<button class="tag" data-tag="' + UI.esc(t) + '" title="نسخ">«' + UI.esc(t) + '»</button>'; }).join('') + '</div></div>'; }).join('') +
    '<div class="note" style="margin-top:14px"><b style="display:block;margin-bottom:4px">أو بحقول الدمج كما في برنامجك القديم</b>' +
    'نزّل ملف الحقول، ثم في Word: المراسلات ← تحديد المستلمين ← استخدام قائمة موجودة ← اختر الملف، وأدرج الحقول من «إدراج حقل دمج». ' +
    'وأسماء حقولك القديمة مقبولة أيضاً: std، nm، he، dept، stage، contin، prov، study.' +
    '<button class="btn sm" id="t-xlsx" style="margin-top:10px">' + Icon('download', 16) + 'ملف الحقول لحقول الدمج</button></div></aside></div>';

  var list = document.getElementById('t-list');
  async function inspect(buf, extra) {
    var zip;
    try { zip = new PizZip(buf); } catch (e) { throw new Error('هذا ليس ملف Word بصيغة ‎.docx. افتحه في Word واحفظه باسم ‎.docx ثم ارفعه.'); }
    if (!zip.file('word/document.xml')) throw new Error('هذا ليس ملف Word بصيغة ‎.docx.');
    var tags = zipTags(zip, OLD_FIELD_ALIASES);
    return checkTags(tags, LETTER_TAGS, extra);
  }
  var chipList = function (c) {
    return c.known.map(function (t) { return '<span class="pill ok plain">' + UI.esc(t) + '</span>'; }).join('') +
      c.unknown.map(function (t) { return '<span class="pill bad plain" title="اسم غير معروف، سيبقى مكانه فارغاً">' + UI.esc(t) + ' ؟</span>'; }).join('');
  };
  var tagsOf = function (t) { return String(t.template_tags || '').split(/[،,]/).map(function (x) { return x.trim(); }).filter(Boolean); };
  var checked = {};
  function rowHtml(t, i) {
    var c = checked[t.name] || (tagsOf(t).length ? checkTags(tagsOf(t), LETTER_TAGS, t.extra_fields) : null);
    return '<div class="trow"><span class="tsw" style="--c:' + UI.esc(t.color || '#5b5bd6') + '">' + Icon('file', 20) + '</span>' +
      '<div class="tmain"><div class="name">' + UI.esc(t.name) + '</div><div class="small">' +
      (t.template_updated_at ? 'حُدّث ' + UI.fmt(String(t.template_updated_at).slice(0, 10)) + ' بواسطة ' + UI.esc(t.template_updated_by || '') : 'القالب الأصلي') +
      (t.extra_fields ? '، ويُسأل عند الإصدار عن: ' + UI.esc(t.extra_fields) : '') + '</div>' +
      (c && c.error ? '<p class="err">' + UI.esc(c.error) + '</p>'
        : c ? '<div class="chips" style="margin-top:8px">' + chipList(c) + '</div>' +
          (c.unknown.length ? '<p class="err" style="margin-top:6px">في القالب ' + c.unknown.length + ' اسم غير معروف وسيبقى مكانه فارغاً.</p>' : '')
        : '<button class="btn sm ghost" data-ck="' + i + '" style="margin-top:6px">' + Icon('search', 16) + 'فحص حقول القالب</button>') + '</div>' +
      '<div class="tact"><button class="btn sm" data-dl="' + i + '">' + Icon('download', 16) + 'تنزيل</button>' +
      '<label class="btn sm">' + Icon('upload', 16) + 'رفع نسخة معدّلة<input type="file" accept=".docx" data-up="' + i + '" hidden></label>' +
      '<button class="btn sm ghost" data-ed="' + i + '">' + Icon('edit', 16) + 'تعديل</button></div></div>';
  }
  // The fields of each template are saved when it is uploaded, so this screen opens without downloading the files.
  async function draw() {
    list.innerHTML = types.map(rowHtml).join('');
    // Templates with no saved fields but already kept in this browser: read their fields here, show them,
    // and save them all in one request.
    var todo = types.filter(function (t) { return !checked[t.name] && !tagsOf(t).length; });
    if (!todo.length) return;
    var items = [];
    await Promise.all(todo.map(function (t) {
      return Templates.peek(t.name).then(function (buf) { return buf ? inspect(buf, t.extra_fields) : null; })
        .then(function (c) { if (c) { checked[t.name] = c; items.push({ name: t.name, tags: c.known.concat(c.unknown) }); } }).catch(function () {});
    }));
    if (!items.length || !document.body.contains(list)) return;
    list.innerHTML = types.map(rowHtml).join('');
    Api.call('setTemplateTags', { items: items }).catch(function () {});
  }
  async function refresh(msg) { App.boot = await Api.call('bootstrap'); types = App.boot.letterTypes; UI.toast(msg); draw(); }

  function reviewDialog(title, c, onSave) {
    var f = UI.modal(title, '<div class="note">النظام وجد في القالب ' + (c.known.length + c.unknown.length) + ' حقلاً.</div><div class="chips">' + chipList(c) + '</div>' +
      (c.unknown.length ? '<p class="err">الأسماء الحمراء غير معروفة: إما أن تصحّحها في Word من قائمة الحقول، أو تجعلها حقولاً تكتبها بنفسك عند الإصدار.</p>' +
        '<label class="row" style="font-size:15px"><input type="checkbox" name="asExtra" style="width:22px;min-height:22px"> اجعلها حقولاً أكتبها عند الإصدار</label>' : '') +
      (c.known.length + c.unknown.length === 0 ? '<p class="err">لا يوجد في القالب أي حقل، فسيخرج الكتاب كما هو بلا معلومات الطالب.</p>' : ''),
      [{ label: 'حفظ القالب', cls: 'pri', onClick: function (form) { return onSave(!!(form.asExtra && form.asExtra.checked)); } }, { label: 'إلغاء' }]);
    return f;
  }
  var mergeExtra = function (old, add) {
    var cur = String(old || '').split(/[،,]/).map(function (x) { return x.trim(); }).filter(Boolean);
    add.forEach(function (x) { if (cur.indexOf(x) < 0) cur.push(x); }); return cur.join('، ');
  };

  list.addEventListener('click', async function (e) {
    var b = e.target.closest('[data-dl],[data-ed],[data-ck]'); if (!b) return;
    if (b.dataset.ck) {
      var tc = types[+b.dataset.ck];
      b.disabled = true; b.textContent = 'جاري الفحص…';
      try {
        var cbuf = await Api.call('getTemplate', { letterType: tc.name }), cc = await inspect(cbuf, tc.extra_fields);
        checked[tc.name] = cc;
        Api.call('updateLetterType', { name: tc.name, patch: { template_tags: cc.known.concat(cc.unknown).join('، ') } }).then(function (nt) { Object.assign(tc, nt); }).catch(function () {});
      } catch (x) { checked[tc.name] = { error: x.message }; }
      draw(); return;
    }
    if (b.dataset.dl) {
      var t = types[+b.dataset.dl];
      try { var buf = await Api.call('getTemplate', { letterType: t.name });
        await UI.saveFile(t.name + '.docx', new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })); }
      catch (x) { UI.toast(x.message, true); }
      return;
    }
    var te = types[+b.dataset.ed];
    UI.modal('تعديل: ' + te.name, '<label class="f">لون الزر<input type="color" name="color" value="' + UI.esc(te.color || '#5b5bd6') + '"></label>' +
      '<label class="f">حقول تُكتب عند الإصدار (افصل بينها بفاصلة)<input name="extra_fields" value="' + UI.esc(te.extra_fields || '') + '" placeholder="مثال: الغرض"></label>' +
      '<label class="f">الجهة المعتادة<input name="default_recipient" value="' + UI.esc(te.default_recipient || '') + '"></label>',
      [{ label: 'حفظ', cls: 'pri', onClick: async function (f) { await Api.call('updateLetterType', { name: te.name, patch: UI.formData(f) }); refresh('حُفظ: ' + te.name); } }]
        .concat(te.linked_step ? [] : [{ label: 'حذف الكتاب', cls: 'danger', onClick: function () { delDialog(te); return false; } }]).concat([{ label: 'إلغاء' }]));
  });
  function delDialog(te) {
    UI.modal('حذف كتاب', '<p>سيُحذف «' + UI.esc(te.name) + '» وزره من شاشة كتب التأييد. الكتب التي صدرت به سابقاً تبقى في السجل.</p>',
      [{ label: 'حذف', cls: 'danger', onClick: async function () { await Api.call('deleteLetterType', { name: te.name }); refresh('حُذف «' + te.name + '»'); } }, { label: 'إلغاء' }]);
  }
  list.addEventListener('change', async function (e) {
    var inp = e.target.closest('[data-up]'); if (!inp || !inp.files[0]) return;
    var t = types[+inp.dataset.up], file = inp.files[0]; inp.value = '';
    try {
      var buf = await file.arrayBuffer(), c = await inspect(buf, t.extra_fields);
      reviewDialog('فحص القالب: ' + t.name, c, async function (asExtra) {
        await Api.call('saveTemplate', { letterType: t.name, data: UI.bufToB64(buf), tags: c.known.concat(c.unknown), extra_fields: asExtra ? mergeExtra(t.extra_fields, c.unknown) : undefined });
        refresh('حُفظ القالب الجديد لـ «' + t.name + '»، وسيُستعمل في الكتب من الآن');
      });
    } catch (x) { UI.toast(x.message, true); }
  });

  document.getElementById('t-new').onclick = function () {
    var picked = null, check = null;
    var f = UI.modal('نوع كتاب جديد', '<label class="f">اسم الكتاب (يظهر على الزر)<input name="name" placeholder="مثال: تأييد إكمال المقررات"></label>' +
      '<div class="form"><label class="f">لون الزر<input type="color" name="color" value="#0f8f86"></label><label class="f">الجهة المعتادة<input name="recipient"></label></div>' +
      '<label class="f">حقول تُكتب عند الإصدار (اختياري)<input name="extra_fields" placeholder="مثال: الغرض"></label>' +
      '<label class="drop">' + Icon('file', 26) + '<span id="n-fname"><b>اختر قالب Word</b> بصيغة ‎.docx</span><input type="file" accept=".docx" id="n-file"></label><div id="n-check"></div>',
      [{ label: 'إضافة الكتاب', cls: 'pri', onClick: async function (form) {
        var x = UI.formData(form);
        if (!picked) throw new Error('اختر قالب Word');
        await Api.call('addLetterType', { name: x.name, color: x.color, recipient: x.recipient, extra_fields: x.extra_fields, tags: check ? check.known.concat(check.unknown) : [], data: UI.bufToB64(picked) });
        refresh('أُضيف «' + x.name + '»، وظهر زره في شاشة كتب التأييد');
      } }, { label: 'إلغاء' }]);
    f.querySelector('#n-file').onchange = async function (e) {
      var file = e.target.files[0]; if (!file) return;
      f.querySelector('#n-fname').textContent = file.name;
      try { picked = await file.arrayBuffer(); check = await inspect(picked, f.extra_fields.value);
        f.querySelector('#n-check').innerHTML = '<div class="chips">' + chipList(check) + '</div>' +
          (check.unknown.length ? '<p class="err" style="margin-top:6px">الأسماء الحمراء غير معروفة. اكتبها في «حقول تُكتب عند الإصدار» إن كانت تُكتب يدوياً.</p>' : ''); }
      catch (x) { picked = null; f.querySelector('#n-check').innerHTML = '<p class="err">' + UI.esc(x.message) + '</p>'; }
    };
  };

  el.querySelector('aside').addEventListener('click', function (e) {
    var b = e.target.closest('.tag'); if (!b) return;
    var txt = '«' + b.dataset.tag + '»';
    Promise.resolve().then(function () { return navigator.clipboard.writeText(txt); })
      .then(function () { UI.toast('نُسخ ' + txt + '، الصقه في Word'); }, function () { UI.toast('انسخ يدوياً: ' + txt); });
  });
  document.getElementById('t-xlsx').onclick = function () {
    var extras = [];
    types.forEach(function (t) { String(t.extra_fields || '').split(/[،,]/).forEach(function (x) { x = x.trim().replace(/\s+/g, '_'); if (x && extras.indexOf(x) < 0) extras.push(x); }); });
    var sample = buildLetterData({ name: 'هبة قاسم أحمد الصفار', gender: 'أنثى', degree: 'ماجستير', dept: 'البرمجيات', admit_year: '2026/2027', status: 'مرحلة الكورسات' },
      {}, App.boot.settings, {}, 'الجهة المعنون إليها', App.user, App.today());
    var head = LETTER_TAGS.concat(extras), ws = XLSX.utils.aoa_to_sheet([head, head.map(function (k) { return sample[k] || ''; })]);
    ws['!cols'] = head.map(function () { return { wch: 18 }; });
    var wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, 'الحقول');
    UI.saveFile('حقول الكتب للدمج.xlsx', new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
      .catch(function (x) { UI.toast(x.message, true); });
  };
  draw();
};
