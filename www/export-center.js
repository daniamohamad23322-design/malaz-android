/* ملاذ المعلم — مركز التصدير والملفات الموحّد (Excel XLSX + صور PNG عالية الدقة + طباعة Cairo + نسخ احتياطي).
   يعتمد على export-kit.js (MalazFiles) وعلى متغيرات التطبيق العامة (appData, OFFICIAL_SUBJECTS ...).
   كل الدوال هنا للقراءة فقط: لا تعدّل بيانات المعلم/ة. */
(function(){
  'use strict';
  var STATUS_AR = { present: 'حاضر', absent: 'غائب', late: 'متأخر', excused: 'غياب بعذر' };
  var STUDENT_STATUS_AR = { dropout: 'متسرب', frequent_absent: 'غياب متكرر', transferred: 'منقول' };
  var LEVEL_AR = { excellent: 'متميز', average: 'متوسط', needs_support: 'يحتاج متابعة' };
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];

  function toast(m){ try { showToast(m); } catch(e){} }
  function students(){ return (appData && appData.students) || []; }
  function term(){ return (appData && appData.semestersData && appData.semestersData[String(appData.semester || 1)]) || {}; }
  function num(v){ if(v === undefined || v === null || v === '') return ''; var n = parseFloat(v); return isNaN(n) ? String(v) : n; }
  function teacherTitle(){ return (appData && appData.teacherGender === 'female') ? 'المعلمة' : 'المعلم'; }
  function todayIso(){
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function title(sheetTitle){
    return [
      'منصة ملاذ المعلم — ' + (appData.schoolName || '') + ' — الصف ' + (appData.grade || '') + (appData.section ? ' (' + appData.section + ')' : ''),
      sheetTitle + ' — الفصل ' + (appData.semester === 2 ? 'الثاني' : 'الأول') + ' — ' + teacherTitle() + ': ' + (appData.teacherName || ''),
      'تاريخ التصدير: ' + todayIso()
    ];
  }
  function fname(base){ return base + '_' + (appData.schoolName || 'مدرسة') + '_' + todayIso(); }
  function needStudents(){ if(!students().length){ toast('⚠️ لا يوجد تلاميذ لتصديرهم'); return false; } return true; }

  /* ---------- بناء الأوراق ---------- */
  function sheetStudents(){
    return { name: 'كشف الطلاب', title: title('كشف الطلاب'),
      headers: ['الرقم', 'اسم التلميذ', 'الجنس', 'اسم الأب', 'اسم الأم', 'هاتف التواصل', 'الحالة الأكاديمية', 'عدد الشهادات', 'التنبيه الصحي', 'المستوى'],
      rows: students().map(function(s, i){ return [i + 1, s.name, s.gender === 'female' ? 'أنثى' : 'ذكر', s.father || '', s.mother || '', s.phone || '', STUDENT_STATUS_AR[s.status] || 'منتظم', s.certificateCount || 0, s.health || '', LEVEL_AR[s.level] || 'متوسط']; }) };
  }
  function sheetAttendance(){
    var att = term().attendance || {};
    var dates = Object.keys(att).filter(function(d){ return att[d] && Object.keys(att[d]).length; }).sort();
    var headers = ['الرقم', 'اسم التلميذ', 'حاضر', 'غائب', 'متأخر', 'غياب بعذر'].concat(dates);
    var rows = students().map(function(s, i){
      var c = { present: 0, absent: 0, late: 0, excused: 0 };
      var cells = dates.map(function(d){ var st = att[d][s.id]; if(st && c[st] !== undefined) c[st]++; return STATUS_AR[st] || ''; });
      return [i + 1, s.name, c.present, c.absent, c.late, c.excused].concat(cells);
    });
    return { name: 'الحضور والغياب', title: title('سجل الحضور والغياب'), headers: headers, rows: rows };
  }
  function sheetExams(){
    var t = term(), ranks = {}; try { ranks = computeStudentRanks().rankMap || {}; } catch(e){}
    var headers = ['الرقم', 'اسم التلميذ'].concat(OFFICIAL_SUBJECTS.map(function(x){ return x.name + ' (' + x.max + ')'; }), ['المرتبة', 'المجموع', 'المعدل / 100']);
    var rows = students().map(function(s, i){
      var tot = 0, cnt = 0;
      var vals = OFFICIAL_SUBJECTS.map(function(sub){ var v = t.exams && t.exams[s.id] ? t.exams[s.id][sub.key] : undefined; var n = num(v); if(n !== '' && typeof n === 'number'){ tot += n; cnt++; } return n; });
      return [i + 1, s.name].concat(vals, [ranks[s.id] || '', cnt ? tot : '', cnt ? Math.round(tot / cnt * 100) / 100 : '']);
    });
    return { name: 'الجلاء (الدرجات)', title: title('بطاقة الجلاء — الدرجات'), headers: headers, rows: rows };
  }
  function sheetQuiz(which, label){
    var t = term(), b = (t.quizzes && t.quizzes[which]) || {};
    var headers = ['الرقم', 'اسم التلميذ'].concat(OFFICIAL_SUBJECTS.map(function(x){ return x.name; }), ['المجموع']);
    var rows = students().map(function(s, i){
      var tot = 0, cnt = 0;
      var vals = OFFICIAL_SUBJECTS.map(function(sub){ var n = num(b[s.id] ? b[s.id][sub.key] : undefined); if(n !== '' && typeof n === 'number'){ tot += n; cnt++; } return n; });
      return [i + 1, s.name].concat(vals, [cnt ? tot : '']);
    });
    return { name: label, title: title(label), headers: headers, rows: rows };
  }
  function sheetBehavior(){
    var t = term(), arc = t.behaviorWeeklyArchive || {}, sp = t.spelling || {};
    var headers = ['الرقم', 'اسم التلميذ'];
    var weeks = [['current', 'الأسبوع الحالي'], ['previous', 'الأسبوع السابق']];
    weeks.forEach(function(w){ DAYS.forEach(function(d){ headers.push(w[1] + ' — ' + d); }); headers.push(w[1] + ' — المجموع'); });
    headers.push('درجة الإملاء الحالية');
    var rows = students().map(function(s, i){
      var r = [i + 1, s.name];
      weeks.forEach(function(w){
        var tot = 0, cnt = 0;
        DAYS.forEach(function(d){ var n = num(arc[w[0]] && arc[w[0]][d] ? arc[w[0]][d][s.id] : undefined); if(n !== '' && typeof n === 'number'){ tot += n; cnt++; } r.push(n); });
        r.push(cnt ? tot : '');
      });
      r.push(num(sp[s.id]));
      return r;
    });
    return { name: 'السلوك والإملاء', title: title('السلوك والإملاء'), headers: headers, rows: rows };
  }
  function sheetWork(key, label){
    var bucket = term()[key] || {};
    var dates = Object.keys(bucket).filter(function(d){ return bucket[d] && bucket[d].status && Object.keys(bucket[d].status).length; }).sort();
    var headers = ['الرقم', 'اسم التلميذ', 'عدد المنجز'].concat(dates.map(function(d){ return d + (bucket[d].lesson ? ' — ' + bucket[d].lesson : ''); }));
    var rows = students().map(function(s, i){
      var done = 0;
      var cells = dates.map(function(d){ var ok = bucket[d].status[s.id] === 'done'; if(ok) done++; return ok ? 'أنجز' : 'لم ينجز'; });
      return [i + 1, s.name, done].concat(cells);
    });
    return { name: label, title: title(label), headers: headers, rows: rows };
  }
  function sheetSchedule(){
    var maxP = (typeof getMaxDayPeriods === 'function') ? getMaxDayPeriods() : 6;
    var headers = ['اليوم'];
    for(var p = 1; p <= maxP; p++) headers.push('الحصة ' + p);
    var rows = DAYS.map(function(day){
      var cnt = (typeof getDayPeriodsCount === 'function') ? getDayPeriodsCount(day) : maxP;
      var r = [day];
      for(var i = 0; i < maxP; i++){
        r.push(i < cnt ? ((appData.schedule && appData.schedule[day] && appData.schedule[day][i]) || '—') : 'نهاية الدوام');
      }
      return r;
    });
    return { name: 'الجدول الأسبوعي', title: title('جدول الحصص الأسبوعي'), headers: headers, rows: rows };
  }

  var QURAN_AR = { memorized: 'محفوظة', review: 'قيد المراجعة', unmemorized: 'غير محفوظة' };
  function sheetQuran(){
    var surahs = [].concat((typeof SYRIAN_CURRICULUM !== 'undefined' && SYRIAN_CURRICULUM.quran) || [], appData.customSurahs || []);
    var qp = appData.quranProgress || {};
    var headers = ['الرقم', 'اسم التلميذ', 'محفوظة', 'قيد المراجعة'].concat(surahs);
    var rows = students().map(function(s, i){
      var m = 0, r = 0, mine = qp[s.id] || {};
      var cells = surahs.map(function(sr){ var st = mine[sr]; if(st === 'memorized') m++; else if(st === 'review') r++; return QURAN_AR[st] || ''; });
      return [i + 1, s.name, m, r].concat(cells);
    });
    return { name: 'القرآن الكريم', title: title('متابعة حفظ القرآن'), headers: headers, rows: rows };
  }
  function sheetFund(){
    var target = parseFloat(appData.targetFundAmount) || 5000;
    var headers = ['الرقم', 'اسم التلميذ', 'المبلغ المطلوب', 'المدفوع — الفصل الأول', 'المدفوع — الفصل الثاني', 'إجمالي المدفوع', 'المتبقي'];
    var rows = students().map(function(s, i){
      var p1 = parseFloat(((appData.semestersData['1'] || {}).fundPayments || {})[s.id]) || 0;
      var p2 = parseFloat(((appData.semestersData['2'] || {}).fundPayments || {})[s.id]) || 0;
      var tot = p1 + p2;
      return [i + 1, s.name, target, p1, p2, tot, Math.max(0, target - tot)];
    });
    return { name: 'صندوق النشاط', title: title('صندوق النشاط'), headers: headers, rows: rows };
  }
  function sheetBooks(termNum){
    var books = (typeof getCurriculumBooksForCurrentGrade === 'function') ? getCurriculumBooksForCurrentGrade(termNum) : [];
    var headers = ['الرقم', 'اسم التلميذ', 'عدد المستلَم'].concat(books);
    var rows = students().map(function(s, i){
      var n = 0;
      var cells = books.map(function(b){ var ok = isBookDelivered(termNum, s.id, b); if(ok) n++; return ok ? 'مستلَم' : 'لم يستلم'; });
      return [i + 1, s.name, n].concat(cells);
    });
    return { name: 'تسليم الكتب — الفصل ' + (termNum === 2 ? 'الثاني' : 'الأول'), title: title('تسليم الكتب — الفصل ' + (termNum === 2 ? 'الثاني' : 'الأول')), headers: headers, rows: rows };
  }
  function sheetPoints(){
    var wallet = appData.rewardsWallet || {}, today = (appData.instantPoints && appData.instantPoints.scores) || {};
    var red = appData.rewardsRedemptions || [];
    var headers = ['الرقم', 'اسم التلميذ', 'نقاط اليوم', 'رصيد النقاط', 'عدد الجوائز المستبدلة'];
    var rows = students().map(function(s, i){
      return [i + 1, s.name, num(today[s.id] || 0), num(wallet[s.id] || 0), red.filter(function(r){ return r.studentId === s.id; }).length];
    });
    return { name: 'نظام النقاط', title: title('نظام النقاط والجوائز'), headers: headers, rows: rows };
  }
  function sheetRedemptions(){
    var red = appData.rewardsRedemptions || [], byId = {};
    students().forEach(function(s){ byId[s.id] = s.name; });
    return { name: 'سجل الجوائز', title: title('سجل استبدال الجوائز'),
      headers: ['التاريخ', 'اسم التلميذ', 'الجائزة', 'النقاط المخصومة'],
      rows: red.map(function(r){ return [r.date || '', byId[r.studentId] || '(تلميذ محذوف)', r.itemName || '', num(r.cost)]; }) };
  }
  function sheetSeating(){
    var sc = appData.seatingChart || { rows: 0, cols: 0, seats: {} }, byId = {};
    students().forEach(function(s){ byId[s.id] = s.name; });
    var headers = ['الصف'], c;
    for(c = 0; c < sc.cols; c++) headers.push('مقعد ' + (c + 1));
    var rows = [], r;
    for(r = 0; r < sc.rows; r++){
      var row = ['الصف ' + (r + 1)];
      for(c = 0; c < sc.cols; c++) row.push(byId[(sc.seats || {})[r + '_' + c]] || '');
      rows.push(row);
    }
    return { name: 'توزيع المقاعد', title: title('مخطط توزيع المقاعد'), headers: headers, rows: rows };
  }

  /* ---------- توليد صور PNG عالية الدقة لجميع الأقسام (خلفية بيضاء دائماً) ---------- */
  function buildImageData(section){
    if(section === 'schedule'){
      var shS = sheetSchedule();
      return { reportTitle: 'جدول الحصص الأسبوعي', base: 'جدول_الحصص', headers: shS.headers, rows: shS.rows };
    }
    if(section === 'students'){
      return {
        reportTitle: 'كشف بيانات الطلاب', base: 'صورة_كشف_الطلاب',
        headers: ['#', 'اسم التلميذ', 'الجنس', 'الحالة', 'المستوى', 'الشهادات'],
        rows: students().map(function(s, i){
          return [i + 1, s.name, s.gender === 'female' ? 'أنثى' : 'ذكر', STUDENT_STATUS_AR[s.status] || 'منتظم', LEVEL_AR[s.level] || 'متوسط', s.certificateCount || 0];
        })
      };
    }
    if(section === 'attendance'){
      var shA = sheetAttendance();
      return {
        reportTitle: 'تقرير الحضور والغياب', base: 'صورة_الحضور_والغياب',
        headers: ['#', 'اسم التلميذ', 'حاضر', 'غائب', 'متأخر', 'بعذر'],
        rows: shA.rows.map(function(r){ return r.slice(0, 6); })
      };
    }
    if(section === 'homework'){
      var cw = sheetWork('classwork', 'الواجب الصفي');
      var hw = sheetWork('homework', 'الواجب المنزلي');
      return {
        reportTitle: 'تقرير إنجاز الواجبات (الصفي والمنزلي)', base: 'صورة_الواجبات',
        headers: ['#', 'اسم التلميذ', 'منجز صفي', 'منجز منزلي', 'الإجمالي'],
        rows: students().map(function(s, i){
          var d1 = (cw.rows[i] && cw.rows[i][2]) || 0;
          var d2 = (hw.rows[i] && hw.rows[i][2]) || 0;
          return [i + 1, s.name, d1, d2, d1 + d2];
        })
      };
    }
    if(section === 'exams'){
      var shE = sheetExams();
      return {
        reportTitle: 'تقرير الامتحانات والدرجات (الجلاء)', base: 'صورة_الدرجات',
        headers: ['#', 'اسم التلميذ', 'المرتبة', 'المجموع', 'المعدل / 100'],
        rows: shE.rows.map(function(r){
          var len = r.length;
          return [r[0], r[1], r[len - 3] || '—', r[len - 2] !== '' ? r[len - 2] : '—', r[len - 1] !== '' ? r[len - 1] : '—'];
        })
      };
    }
    if(section === 'behavior'){
      var shB = sheetBehavior();
      return {
        reportTitle: 'تقرير السلوك والمواظبة والإملاء', base: 'صورة_السلوك',
        headers: ['#', 'اسم التلميذ', 'مجموع الأسبوع الحالي', 'مجموع الأسبوع السابق', 'الإملاء'],
        rows: shB.rows.map(function(r){
          return [r[0], r[1], r[7] !== '' ? r[7] : '—', r[13] !== '' ? r[13] : '—', r[14] !== '' ? r[14] : '—'];
        })
      };
    }
    return null;
  }

  async function exportSectionImage(section){
    if(section !== 'schedule' && !needStudents()) return null;
    var d = buildImageData(section);
    if(!d){ toast('⚠️ قسم غير مدعوم'); return null; }
    try {
      var themeColor = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#1A7F73';
      var blob = await MalazFiles.renderTableImage({
        platformName: 'منصة ملاذ المعلم',
        reportTitle: d.reportTitle,
        metaLine: (appData.schoolName || '') + ' — الصف ' + (appData.grade || '') + (appData.section ? ' (' + appData.section + ')' : '') + ' — ' + teacherTitle() + ': ' + (appData.teacherName || ''),
        dateLine: 'الفصل ' + (appData.semester === 2 ? 'الثاني' : 'الأول') + ' • التاريخ: ' + todayIso(),
        accentColor: themeColor,
        headers: d.headers,
        rows: d.rows
      });
      if(!blob){ toast('⚠️ تعذّر توليد الصورة'); return null; }
      return finish(MalazFiles.download(blob, MalazFiles.safeFileName(fname(d.base)) + '.png'));
    } catch(e){
      console.error('exportSectionImage failed', e);
      toast('⚠️ تعذّر توليد الصورة');
      return null;
    }
  }

  /* ---------- أوامر التصدير ---------- */
  var last = null;
  function finish(info){
    last = info;
    var el = document.getElementById('mzLastFile');
    if(el && info) el.textContent = '📁 آخر ملف: ' + info.name + ' — ' + info.type + ' — ' + info.sizeText;
    return info;
  }
  function run(sheets, base){
    try { return finish(MalazFiles.downloadXlsx(sheets, MalazFiles.safeFileName(fname(base)))); }
    catch(e){ console.error('export failed', e); toast('⚠️ تعذّر إنشاء ملف Excel'); return null; }
  }
  var API = {
    students:   function(){ if(!needStudents()) return; return run([sheetStudents()], 'كشف_الطلاب'); },
    attendance: function(){ if(!needStudents()) return; return run([sheetAttendance()], 'سجل_الحضور'); },
    exams:      function(){ if(!needStudents()) return; return run([sheetExams()], 'كشف_الجلاء'); },
    quizzes:    function(){ if(!needStudents()) return; return run([sheetQuiz('first', 'المذاكرة الأولى'), sheetQuiz('second', 'المذاكرة الثانية')], 'المذاكرات'); },
    behavior:   function(){ if(!needStudents()) return; return run([sheetBehavior()], 'السلوك_والإملاء'); },
    homework:   function(){ if(!needStudents()) return; return run([sheetWork('classwork', 'الواجب الصفي'), sheetWork('homework', 'الواجب المنزلي')], 'الواجبات'); },
    schedule:   function(){ return run([sheetSchedule()], 'الجدول_الأسبوعي'); },
    quran:      function(){ if(!needStudents()) return; return run([sheetQuran()], 'القرآن'); },
    fund:       function(){ if(!needStudents()) return; return run([sheetFund()], 'صندوق_النشاط'); },
    books:      function(){ if(!needStudents()) return; return run([sheetBooks(1), sheetBooks(2)], 'تسليم_الكتب'); },
    points:     function(){ if(!needStudents()) return; return run([sheetPoints(), sheetRedemptions()], 'النقاط_والجوائز'); },
    seating:    function(){ if(!needStudents()) return; return run([sheetSeating()], 'توزيع_المقاعد'); },
    image:      exportSectionImage,
    backup:     function(){ if(typeof exportBackupFile === 'function') return exportBackupFile(); toast('⚠️ النسخ الاحتياطي غير متاح'); },
    restore:    function(){ if(typeof triggerImportBackup === 'function') return triggerImportBackup(); toast('⚠️ الاستعادة غير متاحة'); },
    all:        function(){ if(!needStudents()) return; return run([sheetStudents(), sheetAttendance(), sheetExams(), sheetQuiz('first', 'المذاكرة الأولى'), sheetQuiz('second', 'المذاكرة الثانية'), sheetBehavior(), sheetWork('classwork', 'الواجب الصفي'), sheetWork('homework', 'الواجب المنزلي'), sheetQuran(), sheetFund(), sheetBooks(1), sheetBooks(2), sheetPoints(), sheetSeating()], 'ملف_شامل'); },
    allComplete:function(){ if(!needStudents()) return; return run([sheetStudents(), sheetAttendance(), sheetExams(), sheetQuiz('first', 'المذاكرة الأولى'), sheetQuiz('second', 'المذاكرة الثانية'), sheetBehavior(), sheetWork('classwork', 'الواجب الصفي'), sheetWork('homework', 'الواجب المنزلي'), sheetSchedule(), sheetQuran(), sheetFund(), sheetBooks(1), sheetBooks(2), sheetPoints(), sheetSeating()], 'ملف_ملاذ_الكامل'); }
  };
  window.MalazExport = API;
  window.MalazExport._sheets = { students: sheetStudents, attendance: sheetAttendance, exams: sheetExams, quiz: sheetQuiz, behavior: sheetBehavior, work: sheetWork, schedule: sheetSchedule };

  /* ---------- الواجهة ---------- */
  function row(icon, label, hint, onclick){
    return '<div class="setting-menu-item" onclick="' + onclick + '"><div class="setting-item-lead"><div class="setting-icon-box" style="background:var(--primary-light);color:var(--primary-dark);">' + icon + '</div><div><h4>' + label + '</h4>' + (hint ? '<p style="font-size:.7rem;color:var(--text-light);">' + hint + '</p>' : '') + '</div></div><div>›</div></div>';
  }
  function buildModal(){
    if(document.getElementById('exportCenterModal')) return;
    var html = '<div id="exportCenterModal" class="page-modal" onclick="closeModal(\'exportCenterModal\')"><div class="modal-content" onclick="event.stopPropagation()">' +
      '<div class="modal-header"><h3>📁 مركز التصدير والطباعة والملفات</h3><button class="modal-close-btn" onclick="closeModal(\'exportCenterModal\')">✕</button></div>' +
      '<div id="mzLastFile" style="font-size:.75rem;color:var(--text-light);margin:0 0 8px;min-height:18px;">لم يُصدَّر أي ملف بعد في هذه الجلسة</div>' +
      '<div class="settings-section-title">📊 ملفات Excel حقيقية (XLSX — دعم كامل للعربية وRTL)</div><div class="settings-group-card">' +
      row('📋', 'كشف الطلاب', 'الإضبارة الكاملة والمستوى', 'MalazExport.students()') +
      row('✅', 'الحضور والغياب', 'كل أيام الفصل الحالي', 'MalazExport.attendance()') +
      row('🎓', 'الامتحانات والدرجات (الجلاء)', 'مع المرتبة والمعدل', 'MalazExport.exams()') +
      row('📝', 'المذاكرات', 'الأولى والثانية', 'MalazExport.quizzes()') +
      row('🌟', 'السلوك والإملاء', 'الأسبوع الحالي والسابق', 'MalazExport.behavior()') +
      row('📚', 'الواجبات', 'الصفي والمنزلي', 'MalazExport.homework()') +
      row('🗓️', 'الجدول الأسبوعي', 'جميع الأيام والحصص', 'MalazExport.schedule()') +
      row('📖', 'القرآن الكريم', 'السور المحفوظة وقيد المراجعة', 'MalazExport.quran()') +
      row('💰', 'صندوق النشاط', 'المدفوع والمتبقي لكل تلميذ', 'MalazExport.fund()') +
      row('📦', 'تسليم الكتب', 'الفصلان', 'MalazExport.books()') +
      row('🏆', 'النقاط والجوائز', 'الرصيد وسجل الاستبدال', 'MalazExport.points()') +
      row('🪑', 'توزيع المقاعد', 'مخطط الجلوس الحالي', 'MalazExport.seating()') +
      row('🗂️', 'ملف شامل (كل الأقسام)', 'كل قسم في ورقة مستقلة', 'MalazExport.allComplete()') +
      '</div><div class="settings-section-title">🖼️ تصدير صور PNG عالية الدقة (خلفية بيضاء للطباعة والمشاركة)</div><div class="settings-group-card">' +
      row('👥', 'صورة كشف الطلاب', 'PNG عالية الدقة', "MalazExport.image('students')") +
      row('✅', 'صورة الحضور والغياب', 'PNG عالية الدقة', "MalazExport.image('attendance')") +
      row('📚', 'صورة الواجبات', 'PNG عالية الدقة', "MalazExport.image('homework')") +
      row('🎓', 'صورة الامتحانات والدرجات', 'PNG عالية الدقة', "MalazExport.image('exams')") +
      row('⭐', 'صورة السلوك والإملاء', 'PNG عالية الدقة', "MalazExport.image('behavior')") +
      row('🗓️', 'صورة الجدول الأسبوعي', 'PNG عالية الدقة', "MalazExport.image('schedule')") +
      '</div><div class="settings-section-title">🖨️ الطباعة المباشرة وحفظ PDF (بخط Cairo)</div><div class="settings-group-card">' +
      row('👥', 'طباعة كشف الطلاب', '', "closeModal('exportCenterModal'); openPrintPreviewModal('students')") +
      row('✅', 'طباعة كشف الحضور', '', "closeModal('exportCenterModal'); openPrintPreviewModal('attendance')") +
      row('📚', 'طباعة كشف الواجبات', '', "closeModal('exportCenterModal'); openPrintPreviewModal('homework')") +
      row('🎓', 'طباعة بطاقة الجلاء', '', "closeModal('exportCenterModal'); openPrintPreviewModal('exams')") +
      row('⭐', 'طباعة كشف السلوك', '', "closeModal('exportCenterModal'); openPrintPreviewModal('behavior')") +
      row('🗓️', 'طباعة جدول الحصص', '', "closeModal('exportCenterModal'); openPrintPreviewModal('schedule')") +
      row('💰', 'طباعة صندوق النشاط', '', "closeModal('exportCenterModal'); openPrintPreviewModal('fund')") +
      '</div><div class="settings-section-title">💾 النسخ الاحتياطي والاستعادة</div><div class="settings-group-card">' +
      row('📥', 'تصدير نسخة احتياطية كاملة', 'JSON مع بصمة تحقق SHA-256', 'exportBackupFile()') +
      row('📲', 'مشاركة النسخة الاحتياطية', 'واتساب / تيليغرام / سحابة', 'shareBackupFile()') +
      row('📤', 'استعادة من نسخة احتياطية', 'يُفحص الملف وسلامته قبل الاستبدال', 'triggerImportBackup()') +
      '</div></div></div>';
    var d = document.createElement('div'); d.innerHTML = html; document.body.appendChild(d.firstChild);
  }
  window.openExportCenter = function(){ buildModal(); openModal('exportCenterModal'); };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildModal); else buildModal();
})();
