var IRAQI_MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
Views.home = async function (el) {
  var rows = await App.loadRows(true), today = App.today(), al = computeAlerts(rows, today);
  var tracked = rows.filter(function (r) { return TRACKED_STATUSES.indexOf(r.student.status) >= 0; });
  var cnt = function (f) { return rows.filter(f).length; }, urgent = al.red.length + al.expired.length;
  var stats = [
    ['طلبة مستمرون', tracked.length, '', 'students'],
    ['أقل من 3 أشهر', al.red.length, al.red.length ? 'hot' : '', 'students'],
    ['انتهت مدتهم', al.expired.length, al.expired.length ? 'hot' : '', 'students'],
    ['في الكورسات', cnt(function (r) { return r.student.status === 'مرحلة الكورسات' || r.student.status === 'عائد بالاستمرارية'; }), '', 'courses'],
    ['في البحث والشامل', cnt(function (r) { return r.student.status === 'مرحلة البحث' || r.student.status === 'الامتحان الشامل'; }), '', 'students'],
    ['مؤجلون', cnt(function (r) { return r.student.status === 'مؤجل'; }), '', 'students']
  ];
  // deadline strip: expired column, then this month and the next six
  var y = +today.slice(0, 4), m = +today.slice(5, 7), cols = [{ key: 'gone', title: 'انتهت', sub: 'بلا تمديد', items: [] }];
  for (var i = 0; i < 7; i++) { var mm = (m - 1 + i) % 12, yy = y + Math.floor((m - 1 + i) / 12);
    cols.push({ key: yy + '-' + String(mm + 1).padStart(2, '0'), title: IRAQI_MONTHS[mm], sub: String(yy), items: [], now: i === 0 }); }
  tracked.forEach(function (r) {
    var e = r.timeline.currentEnd; if (!e) return;
    var col = r.timeline.color === 'expired' ? cols[0] : cols.filter(function (c) { return c.key === e.slice(0, 7); })[0];
    if (col) col.items.push(r);
  });
  cols.forEach(function (c) { c.items.sort(function (a, b) { return String(a.timeline.currentEnd).localeCompare(String(b.timeline.currentEnd)); }); });
  var LISTS = [['continuityNoExt', 'عائدون بالاستمرارية بلا تمديد', 'swap'], ['ministerException', 'تجاوزوا سنة تمديد (استثناء الوزير)', 'alert'],
    ['defenseAfterEnd', 'موعد المناقشة بعد انتهاء المدة', 'calendar'], ['englishNoLetter', 'رسالة بالإنجليزية بلا كتاب موافقة', 'file']];
  var depts = {};
  tracked.forEach(function (r) { var d = depts[r.student.dept] = depts[r.student.dept] || { green: 0, yellow: 0, red: 0, expired: 0, n: 0 }; d[r.timeline.color] = (d[r.timeline.color] || 0) + 1; d.n++; });
  var max = Math.max.apply(null, Object.keys(depts).map(function (k) { return depts[k].n; }).concat([1]));
  var short = function (n) { return n.split(' ').slice(0, 2).join(' '); };

  el.innerHTML = '<div class="ph"><div><h1>' + (urgent ? urgent + ' طلبة يحتاجون متابعة الآن' : 'لا يوجد طالب قريب من نهاية مدته') + '</h1>' +
    '<p class="sub">التنبيه يبدأ قبل 3 أشهر من نهاية المدة، وهو نفسه لكل الشهادات.</p></div>' +
    '<a class="btn" href="#students">' + Icon('users', 17) + 'كل الطلبة</a></div>' +
    '<div class="stats">' + stats.map(function (s) { return '<a class="stat ' + s[2] + '" href="#' + s[3] + '"><div class="v">' + s[1] + '</div><div class="k">' + s[0] + '</div></a>'; }).join('') + '</div>' +
    '<section class="panel" style="padding:18px 18px 14px"><div class="panel-h"><h2>نهايات المدد في الأشهر القادمة</h2><span class="small">اضغط على اسم الطالب لفتح صفحته</span></div>' +
    '<div class="strip" role="list">' + cols.map(function (c) {
      return '<div class="mon' + (c.now ? ' now' : '') + (c.key === 'gone' ? ' gone' : '') + '" role="listitem"><h3><span>' + c.title + ' <small>' + c.sub + '</small></span><span class="n">' + c.items.length + '</span></h3>' +
        (c.items.length ? c.items.map(function (r) { var s = r.student;
          return '<a class="chip c-' + r.timeline.color + '" href="#student-' + encodeURIComponent(s.id) + '">' + UI.esc(short(s.name)) + '<small>' + UI.esc(s.degree + '، ' + UI.fmt(r.timeline.currentEnd)) + '</small></a>'; }).join('')
          : '<span class="small">لا أحد</span>') + '</div>'; }).join('') + '</div>' +
    '<div class="legend"><span><i style="background:var(--bad-fill)"></i>أقل من 3 أشهر</span><span><i style="background:var(--warn-fill)"></i>من 3 إلى 6 أشهر</span><span><i style="background:var(--dead-fill)"></i>انتهت</span></div></section>' +
    '<div class="alerts">' + LISTS.map(function (l) { var items = al[l[0]];
      return '<section class="panel alert"><h3>' + Icon(l[2], 18) + l[1] + '<span class="pill plain ' + (items.length ? 'warn' : 'dead') + '">' + items.length + '</span></h3>' +
        (items.length ? '<ul>' + items.map(function (i) {
          return '<li><a href="#student-' + encodeURIComponent(i.id) + '">' + UI.esc(i.name) + '<br><span class="small">' + UI.esc(i.dept + '، ' + i.degree) + '</span></a><span class="num small">' + UI.fmt(i.currentEnd) + '</span></li>'; }).join('') + '</ul>'
          : '<p class="empty">لا أحد حالياً</p>') + '</section>'; }).join('') +
    '<section class="panel alert"><h3>' + Icon('users', 18) + 'المستمرون حسب القسم</h3><div class="depts" style="margin-top:14px">' +
    Object.keys(depts).sort().map(function (k) { var d = depts[k];
      return '<div class="drow"><span>' + UI.esc(k) + '</span><div class="dbar" style="width:' + (d.n / max * 100) + '%">' +
        [['green', 'var(--ok-fill)'], ['yellow', 'var(--warn-fill)'], ['red', 'var(--bad-fill)'], ['expired', 'var(--dead-fill)']].map(function (c) {
          return d[c[0]] ? '<i style="flex:' + d[c[0]] + ';background:' + c[1] + '"></i>' : ''; }).join('') + '</div><span class="num">' + d.n + '</span></div>'; }).join('') +
    '</div></section></div>';
};
