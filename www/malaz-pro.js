/* ============================================================
   منصة ملاذ المعلم — الحزمة الاحترافية المتكاملة (malaz-pro.js)
   ============================================================ */
(function(){
  'use strict';

  var THEMES = [
    { id: 'emerald', name: 'الزمردي', color: '#1A7F73', dark: '#0E5850' },
    { id: 'royal',   name: 'الأزرق الملكي', color: '#2563EB', dark: '#1E40AF' },
    { id: 'violet',  name: 'البنفسجي', color: '#7C3AED', dark: '#5B21B6' },
    { id: 'rose',    name: 'الوردي', color: '#DB2777', dark: '#9D174D' },
    { id: 'amber',   name: 'العنبر', color: '#D97706', dark: '#92400E' },
    { id: 'navy',    name: 'الكحلي', color: '#1E293B', dark: '#0F172A' }
  ];
  var UI_PREFS_KEY = 'malaz_ui_prefs';
  var LOCK_KEY = 'malaz_app_lock';

  function $(id){ return document.getElementById(id); }
  function safeEsc(s){ return (typeof esc === 'function') ? esc(s) : String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function toast(m){ try { if(typeof showToast === 'function') showToast(m); } catch(e){} }
  function clickSfx(){ try { if(typeof soundClick === 'function') soundClick(); } catch(e){} }
  function okSfx(){ try { if(typeof soundSuccess === 'function') soundSuccess(); } catch(e){} }
  function warnSfx(){ try { if(typeof soundWarning === 'function') soundWarning(); } catch(e){} }
  function todayKey(){ return (typeof formatDateLocal === 'function') ? formatDateLocal(new Date()) : new Date().toISOString().slice(0,10); }
  function getApp(){ try { return (typeof appData !== 'undefined' && appData) ? appData : null; } catch(e){ return null; } }
  function getTerm(){ try { return (typeof getCurTermData === 'function') ? getCurTermData() : {}; } catch(e){ return {}; } }

  /* 1. ضمان الحقول الجديدة داخل appData */
  function ensureProData(){
    var ad = getApp(); if(!ad) return;
    if(!ad.uiPrefs || typeof ad.uiPrefs !== 'object') ad.uiPrefs = { theme: 'emerald', mode: ad.darkMode ? 'dark' : 'light', fontSize: 'md' };
    if(!ad.appLock || typeof ad.appLock !== 'object') ad.appLock = { enabled: false, salt: '', hash: '' };
    if(!ad.lessonProgress || typeof ad.lessonProgress !== 'object') ad.lessonProgress = {};
    if(!Array.isArray(ad.calendarEvents)) ad.calendarEvents = [];
    if(!ad.notificationsDone || typeof ad.notificationsDone !== 'object') ad.notificationsDone = {};
    if(!Array.isArray(ad.attachments)) ad.attachments = [];
    if(!Array.isArray(ad.drawRoundIds)) ad.drawRoundIds = [];
    if(!ad.studentPlans || typeof ad.studentPlans !== 'object') ad.studentPlans = {};
    if(!ad.templates) ad.templates = {};
    if(!ad.templates.levelExcellent) ad.templates.levelExcellent = 'نبارك لكم تميز ابنكم/ابنتكم وتفوقه الدائم، نشكر دعمكم ومتابعتكم الرائعة.';
    if(!ad.templates.levelAverage) ad.templates.levelAverage = 'مستوى ابنكم/ابنتكم جيد، ومع قليل من المراجعة اليومية سيصل للتميز بإذن الله.';
    if(!ad.templates.levelNeedsSupport) ad.templates.levelNeedsSupport = 'نرجو التعاون والمتابعة اليومية مع ابنكم/ابنتكم لتقوية المهارات الأساسية، ونحن معكم دائماً.';
    (ad.students || []).forEach(function(s){ if(!s.level) s.level = 'average'; });
  }

  /* 2. نظام الثيم والألوان والوضع الليلي وحجم الخط */
  function readPrefs(){
    var p = { theme: 'emerald', mode: 'light', fontSize: 'md' };
    try {
      var raw = localStorage.getItem(UI_PREFS_KEY);
      if(raw){
        var o = JSON.parse(raw);
        if(o && o.theme) p.theme = o.theme;
        if(o && o.mode) p.mode = o.mode;
        if(o && o.fontSize) p.fontSize = o.fontSize;
      }
    } catch(e){}
    return p;
  }
  function writePrefs(p){
    try { localStorage.setItem(UI_PREFS_KEY, JSON.stringify(p)); } catch(e){}
    var ad = getApp();
    if(ad){
      ad.uiPrefs = { theme: p.theme, mode: p.mode, fontSize: p.fontSize };
      ad.darkMode = (p.mode === 'dark');
    }
  }
  function updateThemeColorMeta(themeId, mode){
    var meta = document.querySelector('meta[name="theme-color"]');
    if(!meta) return;
    if(mode === 'dark'){ meta.setAttribute('content', '#0B1120'); return; }
    var t = THEMES.find(function(x){ return x.id === themeId; }) || THEMES[0];
    meta.setAttribute('content', t.color);
  }
  function applyUiPrefs(p, persist){
    p = p || readPrefs();
    var validTheme = THEMES.some(function(x){ return x.id === p.theme; }) ? p.theme : 'emerald';
    var validMode = (p.mode === 'dark') ? 'dark' : 'light';
    var validFont = (['sm','md','lg'].indexOf(p.fontSize) > -1) ? p.fontSize : 'md';
    var root = document.documentElement;
    root.setAttribute('data-theme', validTheme);
    root.setAttribute('data-mode', validMode);
    root.setAttribute('data-font-size', validFont);
    if(document.body) document.body.classList.toggle('dark-mode', validMode === 'dark');
    updateThemeColorMeta(validTheme, validMode);
    var darkChk = $('toggleDarkModeCheck'); if(darkChk) darkChk.checked = (validMode === 'dark');
    var darkIcon = $('darkModeIcon'); if(darkIcon) darkIcon.textContent = (validMode === 'dark') ? '☀️' : '🌙';
    if(persist){
      writePrefs({ theme: validTheme, mode: validMode, fontSize: validFont });
      try { if(typeof saveData === 'function') saveData(); } catch(e){}
    }
    syncAppearanceControls();
  }
  function setThemeColor(themeId){
    clickSfx();
    var p = readPrefs(); p.theme = themeId;
    applyUiPrefs(p, true);
    renderTeacherAvatar();
    var t = THEMES.find(function(x){ return x.id === themeId; });
    if(t) toast('🎨 تم تفعيل ثيم ' + t.name);
  }
  function setFontSize(size){
    clickSfx();
    var p = readPrefs(); p.fontSize = size;
    applyUiPrefs(p, true);
    toast('🔤 حجم الخط: ' + (size === 'sm' ? 'صغير' : size === 'lg' ? 'كبير' : 'متوسط'));
  }
  function setDarkModePro(on){
    var p = readPrefs(); p.mode = on ? 'dark' : 'light';
    applyUiPrefs(p, true);
  }

  /* 3. أفاتار المعلم والمعلمة Inline SVG بلا أي ملامح وجه إطلاقاً */
  function getFacelessAvatarSvg(gender){
    if(gender === 'female'){
      return '<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="أفاتار معلمة">' +
        '<circle cx="40" cy="40" r="39" fill="var(--primary-light)"/>' +
        '<path d="M16 66 C16 47 22 24 40 20 C58 24 64 47 64 66 Z" fill="var(--primary)"/>' +
        '<path d="M23 36 C25 22 32 16 40 16 C48 16 55 22 57 36 C54 27 47 23 40 23 C33 23 26 27 23 36 Z" fill="var(--primary-dark)"/>' +
        '<ellipse cx="40" cy="39" rx="11.5" ry="13.5" fill="#F3DCCB"/>' +
        '<path d="M26 49 C31 54 49 54 54 49 L62 67 C55 74 48 77 40 77 C32 77 25 74 18 67 Z" fill="var(--primary-dark)"/>' +
        '<path d="M28 51 C34 57 46 57 52 51 L48 63 C44 65 36 65 32 63 Z" fill="var(--theme-accent)" opacity="0.55"/>' +
      '</svg>';
    }
    return '<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="أفاتار معلم">' +
      '<circle cx="40" cy="40" r="39" fill="var(--primary-light)"/>' +
      '<path d="M15 69 C18 55 27 50 40 50 C53 50 62 55 65 69 C58 75 49 78 40 78 C31 78 22 75 15 69 Z" fill="var(--primary-dark)"/>' +
      '<polygon points="34,50 40,61 46,50" fill="#FFFFFF"/>' +
      '<polygon points="38.5,57 41.5,57 41,69 39,69" fill="var(--primary)"/>' +
      '<rect x="35.5" y="45" width="9" height="8" rx="4" fill="#E8CBB7"/>' +
      '<ellipse cx="40" cy="35" rx="12" ry="14" fill="#F3DCCB"/>' +
      '<path d="M27.5 34 C27.5 22 33 17 40 17 C47 17 52.5 22 52.5 34 C50 27 45.5 24.5 40 24.5 C34.5 24.5 30 27 27.5 34 Z" fill="var(--primary-dark)"/>' +
    '</svg>';
  }

  function renderTeacherAvatar(){
    var ad = getApp();
    var g = (ad && ad.teacherGender === 'female') ? 'female' : 'male';
    var av = $('welcomeAvatar');
    if(av){ av.classList.add('mz-avatar-ring'); av.innerHTML = getFacelessAvatarSvg(g); }
    var prev = $('settingsAvatarPreview');
    if(prev) prev.innerHTML = getFacelessAvatarSvg(g);
    var wt = $('welcomeTeacherText');
    if(wt && ad){
      wt.textContent = ((g === 'female') ? 'أهلاً بكِ، أ. ' : 'أهلاً بك، أ. ') + (ad.teacherName || (g === 'female' ? 'المعلمة' : 'المعلم'));
    }
    var ws = $('welcomeSchoolText');
    if(ws && ad){
      var role = (g === 'female') ? 'معلمة' : 'معلم';
      var termTxt = ad.semester === 2 ? 'الفصل الثاني' : 'الفصل الأول';
      ws.textContent = role + ' • ' + (ad.schoolName || 'مدرستك') + ' • الصف ' + (ad.grade || '2') + ' (' + (ad.section || 'أ') + ') • ' + termTxt;
    }
  }

  function setTeacherGenderPro(gender){
    clickSfx();
    var ad = getApp(); if(!ad) return;
    ad.teacherGender = (gender === 'female') ? 'female' : 'male';
    try {
      if(typeof saveData === 'function') saveData();
      if(typeof updateAppUI === 'function') updateAppUI();
      if(typeof applyGenderToDOM === 'function') applyGenderToDOM();
    } catch(e){}
    renderTeacherAvatar();
    syncAppearanceControls();
    okSfx();
    toast(ad.teacherGender === 'female' ? '👩‍🏫 تم ضبط الهوية: معلمة' : '👨‍🏫 تم ضبط الهوية: معلم');
  }

  /* 4. قفل التطبيق الاختياري برمز PIN (SHA-256 + Salt) */
  function bytesToHex(u8){
    var out = '';
    for(var i = 0; i < u8.length; i++) out += u8[i].toString(16).padStart(2, '0');
    return out;
  }
  function makeSaltHex(){
    var u = new Uint8Array(16);
    if(window.crypto && crypto.getRandomValues) crypto.getRandomValues(u);
    else for(var i = 0; i < 16; i++) u[i] = Math.floor(Math.random() * 256);
    return bytesToHex(u);
  }
  async function hashAppPin(pin, salt){
    var input = 'malaz-pin-v1:' + salt + ':' + String(pin);
    if(window.crypto && crypto.subtle){
      var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
      return bytesToHex(new Uint8Array(buf));
    }
    var h = 2166136261;
    for(var i = 0; i < input.length; i++){ h ^= input.charCodeAt(i); h = Math.imul(h, 16777619); }
    return 'f1_' + (h >>> 0).toString(16);
  }
  function getLockConfig(){
    var ad = getApp();
    if(ad && ad.appLock && ad.appLock.enabled && ad.appLock.hash) return ad.appLock;
    try {
      var raw = localStorage.getItem(LOCK_KEY);
      if(raw){
        var o = JSON.parse(raw);
        if(o && o.enabled && o.hash) return o;
      }
    } catch(e){}
    return { enabled: false, salt: '', hash: '' };
  }
  function saveLockConfig(cfg){
    var clean = { enabled: !!cfg.enabled, salt: String(cfg.salt || ''), hash: String(cfg.hash || '') };
    var ad = getApp();
    if(ad){
      ad.appLock = clean;
      /* القفل واحد لكل الجهاز: نطبّقه على كل الصفوف */
      try { Object.keys(multiData.accounts).forEach(function(k){ multiData.accounts[k].appLock = Object.assign({}, clean); }); } catch(e){}
      try { saveData(); } catch(e){}
    }
    try { localStorage.setItem(LOCK_KEY, JSON.stringify(clean)); } catch(e){}
    syncAppearanceControls();
  }
  var _pinBuffer = '';
  var PIN_RESET_KEY = 'malaz_pin_reset';
  function forgotPin(){
    var u = window.malazAuth && window.malazAuth.user();
    if(!u || !window.authSignOut){ alert('لإلغاء الرمز يجب أن تكوني مسجّلة الدخول بحسابك.'); return; }
    if(navigator.onLine === false){ alert('تحتاجين إلى اتصال بالإنترنت لإلغاء الرمز.'); return; }
    if(!window.confirm('لإلغاء رمز القفل سيتم تسجيل خروجك، ثم ادخلي ببريدك وكلمة المرور. بياناتك تبقى كما هي. هل تتابعين؟')) return;
    try { localStorage.setItem(PIN_RESET_KEY, u.uid); } catch(e){ return; }
    window.authSignOut();
  }
  function finishPinReset(uid){
    if(!uid || localStorage.getItem(PIN_RESET_KEY) !== uid) return;
    localStorage.removeItem(PIN_RESET_KEY);
    saveLockConfig({ enabled: false, salt: '', hash: '' });
    var o = document.getElementById('appPinLockOverlay'); if(o) o.classList.remove('show');
  }
  function showAppLockScreen(){
    var cfg = getLockConfig();
    if(!cfg.enabled || !cfg.hash) return;
    /* طلبت إلغاء الرمز وخرجت من الحساب: شاشة الدخول بكلمة المرور هي الحماية */
    if(localStorage.getItem(PIN_RESET_KEY) && window.malazAuth && !window.malazAuth.user()) return;
    _pinBuffer = ''; updatePinDots();
    var err = $('pinLockErr'); if(err) err.textContent = '';
    var ov = $('appPinLockOverlay'); if(ov) ov.classList.add('show');
  }
  function updatePinDots(){
    for(var i = 0; i < 4; i++){
      var d = $('pinDot_' + i);
      if(d) d.classList.toggle('filled', i < _pinBuffer.length);
    }
  }
  async function onPinPadKey(k){
    clickSfx();
    if(k === 'del'){ _pinBuffer = _pinBuffer.slice(0, -1); updatePinDots(); return; }
    if(k === 'clr'){ _pinBuffer = ''; updatePinDots(); return; }
    if(_pinBuffer.length >= 4) return;
    var wait = Math.ceil((getPinFail().until - Date.now()) / 1000);
    if(wait > 0){ var we = $('pinLockErr'); if(we) we.textContent = '⏳ محاولات كثيرة، انتظر ' + wait + ' ثانية'; return; }
    _pinBuffer += String(k);
    updatePinDots();
    if(_pinBuffer.length === 4){
      var cfg = getLockConfig();
      var h = await hashAppPin(_pinBuffer, cfg.salt);
      if(h === cfg.hash){
        setPinFail(0, 0);
        var ov = $('appPinLockOverlay'); if(ov) ov.classList.remove('show');
        _pinBuffer = ''; updatePinDots(); okSfx();
        toast('🔓 تم فتح التطبيق');
      } else {
        warnSfx();
        var err = $('pinLockErr'); if(err) err.textContent = '❌ الرمز غير صحيح، حاول مجدداً';
        _pinBuffer = ''; updatePinDots();
        var n = getPinFail().n + 1;
        setPinFail(n, n % 5 === 0 ? Date.now() + 30000 * (n / 5) : 0);
        if(n % 5 === 0 && err) err.textContent = '⏳ محاولات كثيرة، انتظر ' + (30 * (n / 5)) + ' ثانية';
      }
    }
  }
  function getPinFail(){ try { var o = JSON.parse(localStorage.getItem('malaz_pin_fail') || 'null'); if(o) return { n: +o.n || 0, until: +o.until || 0 }; } catch(e){} return { n: 0, until: 0 }; }
  function setPinFail(n, until){ try { localStorage.setItem('malaz_pin_fail', JSON.stringify({ n: n, until: until })); } catch(e){} }
  /* إعادة القفل عند العودة بعد أكثر من 30 ثانية في الخلفية (المهلة تمنع القفل عند اختيار ملف أو المشاركة) */
  var RELOCK_MS = 30000, _hiddenAt = 0;
  document.addEventListener('visibilitychange', function(){
    if(document.hidden){ _hiddenAt = Date.now(); return; }
    if(_hiddenAt && Date.now() - _hiddenAt > RELOCK_MS) showAppLockScreen();
    _hiddenAt = 0;
  });
  function openPinLockSettingsModal(){
    clickSfx();
    var cfg = getLockConfig();
    var st = $('pinLockStatusLabel');
    if(st) st.textContent = cfg.enabled ? '🔒 القفل مفعّل حالياً (البيانات محمية)' : '🔓 القفل غير مفعّل';
    var curBox = $('pinLockCurWrap'); if(curBox) curBox.style.display = cfg.enabled ? 'block' : 'none';
    var disBtn = $('pinLockDisableBtn'); if(disBtn) disBtn.style.display = cfg.enabled ? 'inline-flex' : 'none';
    var nowBtn = $('pinLockNowBtn'); if(nowBtn) nowBtn.style.display = cfg.enabled ? 'inline-flex' : 'none';
    ['pinLockCur','pinLockNew','pinLockConf'].forEach(function(id){ var el = $(id); if(el) el.value = ''; });
    openModal('appLockSettingsModal');
  }
  async function saveAppPinLock(){
    clickSfx();
    var cfg = getLockConfig();
    if(cfg.enabled){
      var cur = ($('pinLockCur') && $('pinLockCur').value || '').trim();
      var curH = await hashAppPin(cur, cfg.salt);
      if(curH !== cfg.hash){ warnSfx(); toast('⚠️ الرمز الحالي غير صحيح'); return; }
    }
    var n1 = ($('pinLockNew') && $('pinLockNew').value || '').trim();
    var n2 = ($('pinLockConf') && $('pinLockConf').value || '').trim();
    if(!/^\d{4}$/.test(n1)){ warnSfx(); toast('⚠️ أدخل رمزاً مكوناً من 4 أرقام بالضبط'); return; }
    if(n1 !== n2){ warnSfx(); toast('⚠️ الرمزان غير متطابقين'); return; }
    var salt = makeSaltHex();
    var hash = await hashAppPin(n1, salt);
    saveLockConfig({ enabled: true, salt: salt, hash: hash });
    closeModal('appLockSettingsModal');
    okSfx();
    toast('🔒 تم تفعيل قفل التطبيق برمز PIN آمن');
  }
  async function disableAppPinLock(){
    clickSfx();
    var cfg = getLockConfig();
    if(!cfg.enabled) return;
    var cur = ($('pinLockCur') && $('pinLockCur').value || '').trim();
    var curH = await hashAppPin(cur, cfg.salt);
    if(curH !== cfg.hash){ warnSfx(); toast('⚠️ أدخل الرمز الحالي الصحيح لتعطيل القفل'); return; }
    saveLockConfig({ enabled: false, salt: '', hash: '' });
    closeModal('appLockSettingsModal');
    okSfx();
    toast('🔓 تم تعطيل قفل التطبيق');
  }

  /* 5. نسخ أسماء الطلاب الكاملة والنسخ الموحد للحافظة */
  async function copyTextUnified(text){
    if(window.MalazClipboard && typeof window.MalazClipboard.copy === 'function'){
      return await window.MalazClipboard.copy(text);
    }
    var str = String(text == null ? '' : text);
    if(!str) return { ok: false, method: 'empty' };
    if(navigator.clipboard && typeof navigator.clipboard.writeText === 'function'){
      try { await navigator.clipboard.writeText(str); return { ok: true, method: 'clipboard' }; } catch(e){}
    }
    if(typeof copyTextSync === 'function' && copyTextSync(str)) return { ok: true, method: 'execCommand' };
    return { ok: false, method: 'failed' };
  }
  function collectStudentNames(opts){
    opts = opts || {};
    var ad = getApp();
    var list = (ad && ad.students) ? ad.students.slice() : [];
    if(opts.levelFilter && opts.levelFilter !== 'all'){
      list = list.filter(function(s){ return (s.level || 'average') === opts.levelFilter; });
    }
    if(opts.genderFilter && opts.genderFilter !== 'all'){
      list = list.filter(function(s){ return s.gender === opts.genderFilter; });
    }
    var seen = Object.create(null);
    var names = [];
    for(var i = 0; i < list.length; i++){
      var raw = (list[i] && list[i].name != null) ? String(list[i].name).replace(/\s+/g, ' ').trim() : '';
      if(!raw) continue;
      var normKey = raw.toLowerCase();
      if(seen[normKey]) continue;
      seen[normKey] = true;
      names.push(raw);
    }
    return names;
  }
  async function copyAllStudentNames(numbered){
    clickSfx();
    var names = collectStudentNames({
      levelFilter: window._studentLevelFilter || 'all',
      genderFilter: (typeof currentStudentGenderFilter !== 'undefined') ? currentStudentGenderFilter : 'all'
    });
    if(!names.length){ warnSfx(); toast('⚠️ لا توجد أسماء طلاب للنسخ'); return { ok: false, count: 0 }; }
    var text = numbered ? names.map(function(n, idx){ return (idx + 1) + '. ' + n; }).join('\n') : names.join('\n');
    var res = await copyTextUnified(text);
    if(res && res.ok){
      okSfx();
      toast('📋 تم نسخ أسماء الطلاب كاملة (' + names.length + ' اسماً)');
      return { ok: true, count: names.length, text: text, method: res.method };
    }
    warnSfx();
    toast('⚠️ تعذّر نسخ أسماء الطلاب — حاول مرة أخرى');
    return { ok: false, count: names.length };
  }

  /* 6. مستويات الطلاب */
  window._studentLevelFilter = 'all';
  var LEVEL_META = {
    excellent:     { label: 'متميز', icon: '🌟', cls: 'level-excellent' },
    average:       { label: 'متوسط', icon: '📘', cls: 'level-average' },
    needs_support: { label: 'يحتاج متابعة', icon: '🔎', cls: 'level-needs_support' }
  };
  function computeStudentMetrics(sid){
    var t = getTerm();
    var att = t.attendance || {}, present = 0, totalDays = 0, absent = 0, late = 0, excused = 0;
    Object.keys(att).forEach(function(d){
      var st = att[d] && att[d][sid];
      if(!st) return;
      totalDays++;
      if(st === 'present') present++;
      else if(st === 'late'){ present++; late++; }
      else if(st === 'excused') excused++;
      else if(st === 'absent') absent++;
    });
    var attPct = totalDays ? Math.round((present / totalDays) * 100) : null;
    var arc = t.behaviorWeeklyArchive || {}, bSum = 0, bCnt = 0;
    ['current','previous'].forEach(function(wk){
      var wObj = arc[wk] || {};
      Object.keys(wObj).forEach(function(day){
        var v = wObj[day] && wObj[day][sid];
        var f = parseFloat(v);
        if(v !== undefined && v !== null && v !== '' && !isNaN(f)){ bSum += f; bCnt++; }
      });
    });
    var behAvg = bCnt ? Math.round(bSum / bCnt) : null;
    var ex = (t.exams && t.exams[sid]) || {}, eSum = 0, eCnt = 0;
    Object.keys(ex).forEach(function(k){ var f = parseFloat(ex[k]); if(!isNaN(f)){ eSum += f; eCnt++; } });
    var examAvg = eCnt ? Math.round((eSum / eCnt) * 10) / 10 : null;
    var hwDone = 0, hwTotal = 0;
    ['classwork','homework'].forEach(function(k){
      var b = t[k] || {};
      Object.keys(b).forEach(function(d){
        var st = b[d] && b[d].status;
        if(st && Object.keys(st).length){ hwTotal++; if(st[sid] === 'done') hwDone++; }
      });
    });
    var hwPct = hwTotal ? Math.round((hwDone / hwTotal) * 100) : null;
    return { attPct: attPct, present: present, absent: absent, late: late, excused: excused, totalDays: totalDays, behAvg: behAvg, examAvg: examAvg, hwDone: hwDone, hwTotal: hwTotal, hwPct: hwPct };
  }
  function suggestStudentLevel(sid){
    var m = computeStudentMetrics(sid);
    var parts = [];
    if(m.examAvg !== null) parts.push(m.examAvg);
    if(m.behAvg !== null) parts.push(m.behAvg);
    if(m.attPct !== null) parts.push(m.attPct);
    if(m.hwPct !== null) parts.push(m.hwPct);
    if(!parts.length) return 'average';
    var avg = parts.reduce(function(a,b){ return a+b; }, 0) / parts.length;
    if(m.absent >= 3 || avg < 62) return 'needs_support';
    if(avg >= 85) return 'excellent';
    return 'average';
  }
  function setStudentLevel(sid, lvl){
    clickSfx();
    var ad = getApp(); if(!ad) return;
    var s = (ad.students || []).find(function(x){ return x.id === sid; }); if(!s) return;
    s.level = LEVEL_META[lvl] ? lvl : 'average';
    try { saveData(); } catch(e){}
    if(typeof renderStudents === 'function') renderStudents();
    refreshProDashboard();
    okSfx();
    toast('✅ تم تعيين مستوى ' + s.name + ': ' + LEVEL_META[s.level].label);
  }
  function setStudentLevelFilter(lvl){
    clickSfx();
    window._studentLevelFilter = lvl || 'all';
    ['all','excellent','average','needs_support'].forEach(function(k){
      var b = $('btnLvlFilter_' + k);
      if(b) b.className = 'btn btn-sm ' + (window._studentLevelFilter === k ? 'btn-primary' : 'btn-outline');
    });
    if(typeof renderStudents === 'function') renderStudents();
  }
  function sendLevelGroupWhatsApp(lvl){
    clickSfx();
    var ad = getApp(); if(!ad) return;
    var group = (ad.students || []).filter(function(s){ return (s.level || 'average') === lvl; });
    if(!group.length){ warnSfx(); toast('⚠️ لا يوجد طلاب في هذا المستوى'); return; }
    var meta = LEVEL_META[lvl] || LEVEL_META.average;
    var tpls = (typeof getWhatsappTemplates === 'function') ? getWhatsappTemplates() : {};
    var body = lvl === 'excellent' ? (tpls.levelExcellent || '') : lvl === 'needs_support' ? (tpls.levelNeedsSupport || '') : (tpls.levelAverage || '');
    var msg = 'السلام عليكم ورحمة الله وبركاته 🌸\n' +
      'رسالة مخصصة لمجموعة (' + meta.icon + ' ' + meta.label + ') — الصف ' + (ad.grade || '2') + '\n' +
      'الطلاب (' + group.length + '):\n' + group.map(function(s, i){ return (i+1) + '. ' + s.name; }).join('\n') + '\n\n' +
      body + '\n\nمع التقدير:\nأ. ' + (ad.teacherName || '');
    if(typeof sendToWaGroup === 'function') sendToWaGroup(msg, 'other');
    else if(typeof waSend === 'function') waSend(msg, '', 'level_' + lvl, lvl);
  }

  /* 7. رادار المتابعة الذكي (مبني على بيانات حقيقية فقط) */
  function computeSmartRadarAlerts(){
    var ad = getApp(), t = getTerm();
    if(!ad || !ad.students || !ad.students.length) return [];
    var alerts = [], students = ad.students;
    var att = t.attendance || {};
    var attDates = Object.keys(att).filter(function(d){ return att[d] && Object.keys(att[d]).length; }).sort();
    if(attDates.length >= 3){
      var last3 = attDates.slice(-3);
      students.forEach(function(s){
        if(last3.every(function(d){ return att[d][s.id] === 'absent'; })){
          alerts.push({ id: 'abs3_' + s.id, sev: 'high', icon: '🚨', title: 'غياب 3 أيام متتالية: ' + s.name, sub: 'تغيّب آخر 3 أيام دوام مرصودة', action: "MalazPro.openStudentProfile('" + jsq(s.id) + "')" });
        }
      });
    }
    ['homework','classwork'].forEach(function(bucketKey){
      var bk = t[bucketKey] || {};
      var dates = Object.keys(bk).filter(function(d){ return bk[d] && bk[d].status && Object.keys(bk[d].status).length; }).sort();
      if(dates.length >= 2){
        var last2 = dates.slice(-2);
        var lbl = bucketKey === 'homework' ? 'الواجب المنزلي' : 'الواجب الصفي';
        students.forEach(function(s){
          if(last2.every(function(d){ return bk[d].status[s.id] !== 'done'; })){
            alerts.push({ id: 'hw2_' + bucketKey + '_' + s.id, sev: 'med', icon: '📝', title: 'لم يسلّم آخر واجبين (' + lbl + '): ' + s.name, sub: 'يُفضّل متابعة الطالب أو ولي أمره', action: "MalazPro.openStudentProfile('" + jsq(s.id) + "')" });
          }
        });
      }
    });
    var exams = t.exams || {};
    if(typeof OFFICIAL_SUBJECTS !== 'undefined'){
      OFFICIAL_SUBJECTS.forEach(function(sub){
        var recorded = 0, missing = 0;
        students.forEach(function(s){
          var v = exams[s.id] && exams[s.id][sub.key];
          if(v !== undefined && v !== null && v !== '') recorded++; else missing++;
        });
        if(recorded > 0 && missing > 0){
          alerts.push({ id: 'exmiss_' + sub.key, sev: 'info', icon: '📋', title: 'علامات غير مرصودة في ' + sub.shortName, sub: 'بقي ' + missing + ' طالب بدون درجة في هذه المادة', action: "navigateTo('examsPage')" });
        }
      });
    }
    var followIds = Object.create(null);
    try {
      if(typeof computeFollowUpList === 'function'){
        computeFollowUpList().forEach(function(it){ followIds[it.s.id] = it.reasons[0] ? it.reasons[0].text : 'يحتاج متابعة'; });
      }
    } catch(e){}
    students.forEach(function(s){
      if(s.level === 'needs_support' || followIds[s.id]){
        if(!alerts.some(function(a){ return a.id === 'abs3_' + s.id; })){
          alerts.push({ id: 'need_' + s.id, sev: 'med', icon: '🔎', title: 'يحتاج متابعة: ' + s.name, sub: followIds[s.id] || 'مصنّف ضمن مستوى يحتاج متابعة', action: "MalazPro.openStudentProfile('" + jsq(s.id) + "')" });
        }
      }
    });
    var urgentNotes = (ad.notes || []).filter(function(n){ return !n.done && n.category === 'urgent'; });
    if(urgentNotes.length){
      alerts.push({ id: 'notes_urgent', sev: 'med', icon: '📌', title: 'لديك ' + urgentNotes.length + ' مهام عاجلة غير منجزة', sub: urgentNotes[0].text, action: "navigateTo('notesPage')" });
    }
    return alerts;
  }

  /* 8. تحديث لوحة الرئيسية */
  function refreshProDashboard(){
    ensureProData();
    var ad = getApp(), t = getTerm();
    if(!ad) return;
    renderTeacherAvatar();

    var students = ad.students || [];
    var today = todayKey();
    var todayAtt = (t.attendance && t.attendance[today]) || {};
    var presentToday = 0, recordedToday = 0;
    students.forEach(function(s){
      var st = todayAtt[s.id];
      if(!st) return;
      recordedToday++;
      if(st === 'present' || st === 'late') presentToday++;
    });
    var attPct = recordedToday ? Math.round((presentToday / recordedToday) * 100) : 0;
    var pctEl = $('kpiAttendancePct'); if(pctEl) pctEl.textContent = recordedToday ? (attPct + '%') : '—';
    var ringEl = $('kpiAttendanceRing');
    if(ringEl){
      var circ = 2 * Math.PI * 16;
      ringEl.setAttribute('stroke-dasharray', circ.toFixed(1));
      ringEl.setAttribute('stroke-dashoffset', (circ - (circ * (recordedToday ? attPct : 0) / 100)).toFixed(1));
    }
    var subAtt = $('kpiAttendanceSub');
    if(subAtt) subAtt.textContent = recordedToday ? (presentToday + ' / ' + students.length + ' حاضر') : 'لم يُرصد اليوم';

    var arcCur = (t.behaviorWeeklyArchive && t.behaviorWeeklyArchive.current) || {};
    var starCount = 0, pointsTotal = 0;
    students.forEach(function(s){
      pointsTotal += (ad.rewardsWallet && ad.rewardsWallet[s.id]) || 0;
      var sSum = 0, sCnt = 0;
      Object.keys(arcCur).forEach(function(d){ var v = parseFloat(arcCur[d] && arcCur[d][s.id]); if(!isNaN(v)){ sSum += v; sCnt++; } });
      if(sCnt && (sSum / sCnt) >= 85) starCount++;
    });
    var behEl = $('kpiBehaviorScore'); if(behEl) behEl.textContent = pointsTotal || starCount;
    var behSub = $('kpiBehaviorSub'); if(behSub) behSub.textContent = starCount ? (starCount + ' متميز سلوكياً') : 'نقاط التميز';

    var schedBox = $('homeTodayScheduleList');
    if(schedBox){
      var todayName = (typeof getTodayArabicDayName === 'function') ? getTodayArabicDayName() : 'الأحد';
      if(todayName === 'الجمعة' || todayName === 'السبت'){
        schedBox.innerHTML = '<div style="padding:14px;text-align:center;font-size:.82rem;color:var(--text-light);">☕ اليوم عطلة نهاية أسبوع — استراحة سعيدة</div>';
      } else {
        var count = (typeof getDayPeriodsCount === 'function') ? getDayPeriodsCount(todayName) : 6;
        var subs = (ad.schedule && ad.schedule[todayName]) || [];
        var timeline = (typeof getScheduleTimeline === 'function') ? getScheduleTimeline(count).filter(function(x){ return x.type === 'period'; }) : [];
        var nowMin = new Date().getHours() * 60 + new Date().getMinutes();
        var stParts = String(ad.schoolStartTime || '08:00').split(':').map(Number);
        var curM = (stParts[0] || 8) * 60 + (stParts[1] || 0);
        var pDur = parseInt(ad.periodDuration || 40, 10), bDur = parseInt(ad.breakDuration || 10, 10);
        var rowsHtml = '';
        for(var p = 0; p < Math.min(count, 4); p++){
          var pStart = curM, pEnd = curM + pDur;
          curM += pDur; if(p === 1 || (p === 3 && count > 4)) curM += bDur;
          var statusCls = nowMin >= pStart && nowMin < pEnd ? 'now' : (nowMin < pStart ? 'next' : 'done');
          var statusTxt = statusCls === 'now' ? 'نشطة الآن' : (statusCls === 'next' ? 'قادمة' : 'منتهية');
          var subName = subs[p] || ('الحصة ' + (p + 1));
          var timeLbl = timeline[p] ? timeline[p].timeRange.split(' - ')[0] : '';
          var lp = ad.lessonProgress && ad.lessonProgress[todayName + '_' + p];
          var lpHint = (lp && lp.lastLesson) ? (' • آخر درس: ' + safeEsc(lp.lastLesson)) : '';
          rowsHtml += '<div class="mz-today-period-row" onclick="MalazPro.openLessonProgress(\'' + jsq(todayName) + '\',' + p + ')">' +
            '<div style="display:flex;align-items:center;gap:10px;min-width:0;">' +
              '<div class="mz-quick-icon" style="background:var(--primary-light);color:var(--primary);width:36px;height:36px;">📖</div>' +
              '<div style="min-width:0;"><div style="font-weight:800;font-size:.86rem;color:var(--text);">الحصة ' + (p + 1) + (timeLbl ? ' • ' + safeEsc(timeLbl) : '') + '</div>' +
              '<div style="font-size:.74rem;color:var(--text-light);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + safeEsc(subName) + lpHint + '</div></div>' +
            '</div><span class="mz-period-badge ' + statusCls + '">' + statusTxt + '</span></div>';
        }
        schedBox.innerHTML = rowsHtml || '<div style="padding:14px;text-align:center;font-size:.8rem;color:var(--text-light);">اضغط «عرض الكل» لإعداد الجدول</div>';
      }
    }

    var alerts = computeSmartRadarAlerts();
    var radarCard = $('smartRadarCard'), radarList = $('smartRadarList');
    if(radarCard && radarList){
      if(!alerts.length){ radarCard.style.display = 'none'; }
      else {
        radarCard.style.display = 'block';
        radarList.innerHTML = alerts.slice(0, 5).map(function(a){
          return '<div class="mz-radar-item sev-' + a.sev + '" onclick="' + a.action + '">' +
            '<div style="display:flex;align-items:center;gap:9px;min-width:0;">' +
              '<span style="font-size:1.15rem;">' + a.icon + '</span>' +
              '<div style="min-width:0;"><div style="font-weight:800;font-size:.82rem;color:var(--text);">' + safeEsc(a.title) + '</div>' +
              '<div style="font-size:.71rem;color:var(--text-light);">' + safeEsc(a.sub) + '</div></div>' +
            '</div><span style="color:var(--text-light);font-weight:800;">‹</span></div>';
        }).join('');
      }
    }

    var unreadNotifs = getUnifiedNotifications().filter(function(n){ return !n.done; }).length;
    var badge = $('heroNotifBadge');
    if(badge){ badge.textContent = unreadNotifs > 9 ? '9+' : String(unreadNotifs); badge.classList.toggle('show', unreadNotifs > 0); }

    var achGrid = $('teacherAchievementsGrid');
    if(achGrid){
      var weekLessons = 0;
      ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس'].forEach(function(d){ weekLessons += (typeof getDayPeriodsCount === 'function') ? getDayPeriodsCount(d) : 6; });
      var hwCount = Object.keys(t.classwork || {}).length + Object.keys(t.homework || {}).length;
      var certsCount = students.reduce(function(acc, s){ return acc + (s.certificateCount || 0); }, 0);
      var doneTasks = (ad.notes || []).filter(function(n){ return n.done; }).length;
      achGrid.innerHTML =
        '<div class="mz-ach-cell"><b>' + weekLessons + '</b><span>حصة/أسبوع</span></div>' +
        '<div class="mz-ach-cell"><b>' + students.length + '</b><span>طلاب الصف</span></div>' +
        '<div class="mz-ach-cell"><b>' + hwCount + '</b><span>واجبات مرصودة</span></div>' +
        '<div class="mz-ach-cell"><b>' + (certsCount + doneTasks) + '</b><span>إنجاز وشهادة</span></div>';
    }

    updateHomeSyncBar();
  }

  /* 9. البحث السريع */
  function openQuickSearchModal(){
    clickSfx();
    var inp = $('globalQuickSearchInput'); if(inp) inp.value = '';
    renderQuickSearchResults('');
    openModal('quickSearchModal');
    setTimeout(function(){ if(inp) inp.focus(); }, 180);
  }
  function renderQuickSearchResults(q){
    var box = $('globalQuickSearchResults'); if(!box) return;
    var ad = getApp(), list = (ad && ad.students) ? ad.students : [];
    var term = String(q || '').trim().toLowerCase();
    var matches = term ? list.filter(function(s){
      return (s.name && s.name.toLowerCase().indexOf(term) !== -1) ||
             (s.father && s.father.toLowerCase().indexOf(term) !== -1) ||
             (s.phone && String(s.phone).indexOf(term) !== -1);
    }) : list.slice(0, 8);
    if(!matches.length){ box.innerHTML = '<div style="text-align:center;padding:18px;color:var(--text-light);font-size:.84rem;">لا توجد نتائج مطابقة</div>'; return; }
    box.innerHTML = matches.map(function(s){
      var lvl = LEVEL_META[s.level] || LEVEL_META.average;
      var ph = (typeof formatWhatsAppNumber === 'function') ? formatWhatsAppNumber(s.phone) : '';
      return '<div class="list-item" style="padding:10px 12px;">' +
        '<div style="flex:1;min-width:140px;cursor:pointer;" onclick="closeModal(\'quickSearchModal\'); MalazPro.openStudentProfile(\'' + jsq(s.id) + '\')">' +
          '<div style="font-weight:800;font-size:.88rem;">' + safeEsc(s.name) + ' <span class="level-pill ' + lvl.cls + '">' + lvl.icon + ' ' + lvl.label + '</span></div>' +
          '<div style="font-size:.73rem;color:var(--text-light);margin-top:2px;">الأب: ' + safeEsc(s.father || '—') + (s.phone ? ' • 📞 ' + safeEsc(s.phone) : '') + '</div>' +
        '</div>' +
        '<div style="display:flex;gap:5px;">' +
          '<button type="button" class="btn btn-sm btn-primary" onclick="closeModal(\'quickSearchModal\'); MalazPro.openStudentProfile(\'' + jsq(s.id) + '\')">ملف الطالب</button>' +
          (ph ? '<a class="btn btn-sm btn-whatsapp" style="text-decoration:none;" target="_blank" href="https://wa.me/' + ph + '">💬</a>' : '') +
        '</div></div>';
    }).join('');
  }

  /* 10. ملف الطالب + رسوم التطور SVG + التقرير الأسبوعي */
  var _profileStudentId = null, _profilePeriod = 'month';
  function buildStudentProgressSvg(sid, period){
    var t = getTerm(), arc = t.behaviorWeeklyArchive || {};
    var days = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس'];
    var curPts = days.map(function(d){ var v = parseFloat(arc.current && arc.current[d] && arc.current[d][sid]); return isNaN(v) ? 0 : Math.min(100, Math.max(0, v)); });
    var prevPts = days.map(function(d){ var v = parseFloat(arc.previous && arc.previous[d] && arc.previous[d][sid]); return isNaN(v) ? 0 : Math.min(100, Math.max(0, v)); });
    var ex = (t.exams && t.exams[sid]) || {}, subBars = [];
    if(typeof OFFICIAL_SUBJECTS !== 'undefined'){
      OFFICIAL_SUBJECTS.forEach(function(sub){ var v = parseFloat(ex[sub.key]); if(!isNaN(v)) subBars.push({ name: sub.shortName, val: Math.min(100, Math.max(0, v)) }); });
    }
    var curPoly = curPts.map(function(v, i){ return (26 + i * 68) + ',' + (116 - v * 0.92).toFixed(1); }).join(' ');
    var prevPoly = prevPts.map(function(v, i){ return (26 + i * 68) + ',' + (116 - v * 0.92).toFixed(1); }).join(' ');
    var curNonZ = curPts.filter(Boolean), prevNonZ = prevPts.filter(Boolean);
    var curAvg = curNonZ.length ? Math.round(curNonZ.reduce(function(a,b){return a+b;},0) / curNonZ.length) : 0;
    var prevAvg = prevNonZ.length ? Math.round(prevNonZ.reduce(function(a,b){return a+b;},0) / prevNonZ.length) : 0;
    var diff = curAvg - prevAvg;
    var diffLbl = (curAvg && prevAvg) ? (diff >= 0 ? ('▲ +' + diff + ' عن السابق') : ('▼ ' + diff + ' عن السابق')) : 'قارن برصد أسبوعين';

    var lineSvg = '<div style="margin-bottom:10px;">' +
      '<div style="display:flex;justify-content:space-between;font-size:.75rem;font-weight:800;margin-bottom:4px;"><span>📈 تطور السلوك (' + (period === 'week' ? 'الأسبوع' : period === 'term' ? 'الفصل' : 'الشهر') + ')</span><span style="color:var(--primary);">' + diffLbl + '</span></div>' +
      '<svg class="mz-svg-chart" viewBox="0 0 320 140">' +
        '<line x1="20" y1="24" x2="306" y2="24" stroke="var(--border)" stroke-dasharray="3"/>' +
        '<line x1="20" y1="70" x2="306" y2="70" stroke="var(--border)" stroke-dasharray="3"/>' +
        '<line x1="20" y1="116" x2="306" y2="116" stroke="var(--border)"/>' +
        '<polyline fill="none" stroke="#94A3B8" stroke-width="2" stroke-dasharray="4" points="' + prevPoly + '"/>' +
        '<polyline fill="none" stroke="var(--primary)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="' + curPoly + '"/>' +
        curPts.map(function(v, i){
          var x = 26 + i * 68, y = (116 - v * 0.92).toFixed(1);
          return '<circle cx="' + x + '" cy="' + y + '" r="4.5" fill="var(--primary)"/><text x="' + x + '" y="133" text-anchor="middle" font-size="9" fill="var(--text-light)">' + days[i] + '</text>';
        }).join('') +
      '</svg>' +
      '<div style="display:flex;gap:12px;font-size:.68rem;color:var(--text-light);justify-content:center;"><span>● المتصل: الأسبوع الحالي</span><span>┈ المتقطع: الأسبوع السابق</span></div></div>';

    var gradesSvg = '';
    if(subBars.length){
      var slice = subBars.slice(0, 8);
      var bw = Math.min(34, Math.floor(270 / slice.length) - 6), step = Math.floor(280 / slice.length);
      gradesSvg = '<div><div style="font-size:.75rem;font-weight:800;margin-bottom:4px;">📊 درجات المواد المرصودة</div><svg class="mz-svg-chart" viewBox="0 0 320 125">' +
        slice.map(function(b, i){
          var x = 20 + i * step, h = Math.max(4, b.val * 0.85), y = 98 - h;
          return '<rect x="' + x + '" y="' + y.toFixed(1) + '" width="' + bw + '" height="' + h.toFixed(1) + '" rx="5" fill="var(--primary)"/>' +
                 '<text x="' + (x + bw/2).toFixed(1) + '" y="' + (y - 3).toFixed(1) + '" text-anchor="middle" font-size="8.5" font-weight="700" fill="var(--text)">' + b.val + '</text>' +
                 '<text x="' + (x + bw/2).toFixed(1) + '" y="114" text-anchor="middle" font-size="8" fill="var(--text-light)">' + safeEsc(b.name.slice(0,6)) + '</text>';
        }).join('') + '</svg></div>';
    }
    return lineSvg + gradesSvg;
  }

  function openStudentProfileModal(sid){
    clickSfx();
    var ad = getApp(); if(!ad) return;
    var s = (ad.students || []).find(function(x){ return x.id === sid; }); if(!s) return;
    _profileStudentId = sid;
    renderStudentProfileBody();
    openModal('studentProfileModal');
  }
  function renderStudentProfileBody(){
    var box = $('studentProfileBody'); if(!box || !_profileStudentId) return;
    var ad = getApp(), s = (ad.students || []).find(function(x){ return x.id === _profileStudentId; }); if(!s) return;
    var m = computeStudentMetrics(s.id);
    var lvl = LEVEL_META[s.level] || LEVEL_META.average;
    var suggested = suggestStudentLevel(s.id), sugMeta = LEVEL_META[suggested];
    var plan = (ad.studentPlans && ad.studentPlans[s.id]) || '';
    var cleanPhone = (typeof formatWhatsAppNumber === 'function') ? formatWhatsAppNumber(s.phone) : '';

    box.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;">' +
        '<div><div style="font-size:1.05rem;font-weight:800;">' + safeEsc(s.name) + '</div>' +
        '<div style="font-size:.76rem;color:var(--text-light);">الأب: ' + safeEsc(s.father || '—') + ' • <span class="level-pill ' + lvl.cls + '">' + lvl.icon + ' ' + lvl.label + '</span></div></div>' +
        (cleanPhone ? '<a href="https://wa.me/' + cleanPhone + '" target="_blank" class="btn btn-sm btn-whatsapp" style="text-decoration:none;">💬 ولي الأمر</a>' : '') +
      '</div>' +
      '<div class="mz-profile-kpis">' +
        '<div class="mz-profile-kpi"><b>' + (m.attPct !== null ? m.attPct + '%' : '—') + '</b><span>معدل الحضور</span><div class="mz-kpi-bar"><i style="width:' + (m.attPct || 0) + '%;background:#16A34A;"></i></div></div>' +
        '<div class="mz-profile-kpi"><b>' + (m.behAvg !== null ? m.behAvg + '%' : '—') + '</b><span>السلوك</span><div class="mz-kpi-bar"><i style="width:' + (m.behAvg || 0) + '%;background:#D97706;"></i></div></div>' +
        '<div class="mz-profile-kpi"><b>' + (m.examAvg !== null ? m.examAvg : '—') + '</b><span>معدل الدرجات</span><div class="mz-kpi-bar"><i style="width:' + (m.examAvg || 0) + '%;background:var(--primary);"></i></div></div>' +
      '</div>' +
      '<div style="background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:10px;margin-bottom:10px;">' +
        '<div style="font-size:.78rem;font-weight:800;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;"><span>🎯 مستوى الطالب</span><button type="button" class="btn btn-sm btn-outline" style="padding:3px 8px;font-size:.7rem;" onclick="MalazPro.setStudentLevel(\'' + jsq(s.id) + '\',\'' + suggested + '\'); MalazPro.renderStudentProfileBody();">✨ اقتراح: ' + sugMeta.label + '</button></div>' +
        '<div class="mz-seg-control" style="padding:0;">' +
          '<button type="button" class="mz-seg-btn ' + (s.level === 'excellent' ? 'active' : '') + '" onclick="MalazPro.setStudentLevel(\'' + jsq(s.id) + '\',\'excellent\'); MalazPro.renderStudentProfileBody();">🌟 متميز</button>' +
          '<button type="button" class="mz-seg-btn ' + (s.level === 'average' || !s.level ? 'active' : '') + '" onclick="MalazPro.setStudentLevel(\'' + jsq(s.id) + '\',\'average\'); MalazPro.renderStudentProfileBody();">📘 متوسط</button>' +
          '<button type="button" class="mz-seg-btn ' + (s.level === 'needs_support' ? 'active' : '') + '" onclick="MalazPro.setStudentLevel(\'' + jsq(s.id) + '\',\'needs_support\'); MalazPro.renderStudentProfileBody();">🔎 متابعة</button>' +
        '</div></div>' +
      '<div style="background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:10px;margin-bottom:10px;">' +
        '<div style="display:flex;gap:4px;margin-bottom:8px;">' +
          ['week','month','term'].map(function(pr){
            var lbl = pr === 'week' ? 'الأسبوع' : pr === 'month' ? 'الشهر' : 'الفصل';
            return '<button type="button" class="btn btn-sm ' + (_profilePeriod === pr ? 'btn-primary' : 'btn-outline') + '" style="flex:1;padding:5px;" onclick="MalazPro.setProfilePeriod(\'' + pr + '\')">' + lbl + '</button>';
          }).join('') +
        '</div>' + buildStudentProgressSvg(s.id, _profilePeriod) +
      '</div>' +
      '<div class="mz-profile-actions">' +
        '<button type="button" class="mz-profile-act-btn" onclick="MalazPro.sendWeeklyParentReportText(\'' + jsq(s.id) + '\')"><b>📲 تقرير أسبوعي (واتساب)</b><span>إرسال نص مرتب لولي الأمر</span></button>' +
        '<button type="button" class="mz-profile-act-btn" onclick="MalazPro.exportWeeklyParentReportImage(\'' + jsq(s.id) + '\')"><b>🖼️ تقرير أسبوعي (صورة PNG)</b><span>صورة أنيقة جاهزة للمشاركة</span></button>' +
        '<button type="button" class="mz-profile-act-btn" onclick="closeModal(\'studentProfileModal\'); openCertificateModal(\'' + jsq(s.id) + '\',\'general\')"><b>🎓 إصدار شهادة شكر</b><span>شهادة تقدير فورية</span></button>' +
        '<button type="button" class="mz-profile-act-btn" onclick="MalazPro.openStudentAttachments(\'' + jsq(s.id) + '\')"><b>📎 مرفقات الطالب</b><span>صور وملفات PDF</span></button>' +
      '</div>' +
      '<div style="background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:10px;">' +
        '<label style="font-size:.78rem;font-weight:800;display:block;margin-bottom:5px;">📋 خطة علاجية / إثرائية وملاحظات التقدم:</label>' +
        '<textarea id="stuPlanNoteInput" rows="2" style="width:100%;padding:8px;border-radius:10px;border:1px solid var(--border);font-family:inherit;font-size:.82rem;" placeholder="اكتب خطة الدعم أو الإثراء للطالب...">' + safeEsc(plan) + '</textarea>' +
        '<button type="button" class="btn btn-sm btn-primary" style="margin-top:6px;" onclick="MalazPro.saveStudentPlan(\'' + jsq(s.id) + '\')">💾 حفظ الخطة</button>' +
      '</div>';
  }
  function buildWeeklyReportObject(sid){
    var ad = getApp(), s = (ad.students || []).find(function(x){ return x.id === sid; }); if(!s) return null;
    var m = computeStudentMetrics(sid), lvl = LEVEL_META[s.level] || LEVEL_META.average;
    var titleRole = ad.teacherGender === 'female' ? 'المعلمة' : 'المعلم';
    return {
      student: s, metrics: m, levelLabel: lvl.label,
      plan: (ad.studentPlans && ad.studentPlans[sid]) || '',
      teacherLine: titleRole + ': أ. ' + (ad.teacherName || ''),
      schoolLine: (ad.schoolName || '') + ' — الصف ' + (ad.grade || '2') + ' (' + (ad.section || 'أ') + ')',
      dateStr: todayKey()
    };
  }
  function sendWeeklyParentReportText(sid){
    clickSfx();
    var r = buildWeeklyReportObject(sid); if(!r) return;
    var s = r.student, m = r.metrics;
    var msg = 'السلام عليكم ورحمة الله وبركاته 🌸\n📋 *التقرير الأسبوعي لولي الأمر — منصة ملاذ المعلم*\n━━━━━━━━━━━━━━━━━━━━\n' +
      '🏫 ' + r.schoolLine + '\n👤 الطالب/ة: *' + s.name + '*\n📅 التاريخ: ' + r.dateStr + '\n━━━━━━━━━━━━━━━━━━━━\n' +
      '✅ *الحضور والغياب:* حاضر (' + m.present + ') | غائب (' + m.absent + ') | متأخر (' + m.late + ') | بعذر (' + m.excused + ')' + (m.attPct !== null ? ' — نسبة الحضور: ' + m.attPct + '%' : '') + '\n' +
      '📚 *الواجبات:* أنجز ' + m.hwDone + ' من أصل ' + m.hwTotal + (m.hwPct !== null ? ' (' + m.hwPct + '%)' : '') + '\n' +
      '⭐ *السلوك:* ' + (m.behAvg !== null ? m.behAvg + ' / 100' : 'لم يُرصد') + '\n' +
      '🎓 *العلامات:* ' + (m.examAvg !== null ? 'المعدل ' + m.examAvg + ' / 100' : 'لم تُرصد بعد') + '\n' +
      '🎯 *مستوى التقدم:* ' + r.levelLabel + '\n' +
      (r.plan ? '📝 *ملاحظات وخطة المتابعة:* ' + r.plan + '\n' : '') +
      '━━━━━━━━━━━━━━━━━━━━\nمع خالص التقدير:\n' + r.teacherLine;
    var ph = (typeof formatWhatsAppNumber === 'function') ? formatWhatsAppNumber(s.phone) : '';
    if(typeof waSend === 'function') waSend(msg, ph, 'weekly_report', sid);
  }
  async function exportWeeklyParentReportImage(sid){
    clickSfx();
    var r = buildWeeklyReportObject(sid); if(!r || !window.MalazFiles || !MalazFiles.renderTableImage) return;
    var s = r.student, m = r.metrics;
    var rows = [
      ['الحضور والغياب', 'حاضر: ' + m.present + ' • غائب: ' + m.absent + ' • متأخر: ' + m.late + ' • بعذر: ' + m.excused + (m.attPct !== null ? ' (' + m.attPct + '%)' : '')],
      ['الواجبات', m.hwTotal ? (m.hwDone + ' من ' + m.hwTotal + ' (' + m.hwPct + '%)') : 'لم تُرصد بعد'],
      ['متوسط السلوك', m.behAvg !== null ? (m.behAvg + ' / 100') : 'لم يُرصد بعد'],
      ['معدل العلامات', m.examAvg !== null ? (m.examAvg + ' / 100') : 'لم تُرصد بعد'],
      ['مستوى التقدم', r.levelLabel],
      ['الملاحظات والخطة', r.plan || 'أداء طيب، نرجو استمرار المتابعة']
    ];
    var accent = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#1A7F73';
    var blob = await MalazFiles.renderTableImage({
      platformName: 'منصة ملاذ المعلم', reportTitle: 'التقرير الأسبوعي لولي أمر الطالب: ' + s.name,
      metaLine: r.schoolLine + ' — ' + r.teacherLine, dateLine: 'التاريخ: ' + r.dateStr,
      accentColor: accent, headers: ['البند', 'التفاصيل والتقييم'], rows: rows,
      footerLine: 'تقرير دوري صادر من منصة ملاذ المعلم — نتمنى لابنكم دوام التفوق'
    });
    if(blob) MalazFiles.download(blob, MalazFiles.safeFileName('تقرير_أسبوعي_' + s.name + '_' + r.dateStr) + '.png');
  }

  /* 11. «أين وصلنا؟» في الجدول */
  var _lpKey = null;
  function openLessonProgressModal(day, idx){
    clickSfx(); ensureProData();
    var ad = getApp(); if(!ad) return;
    _lpKey = day + '_' + idx;
    var sub = (ad.schedule && ad.schedule[day] && ad.schedule[day][idx]) || ('الحصة ' + (idx + 1));
    var cur = ad.lessonProgress[_lpKey] || {};
    var hdr = $('lpModalSubjectHeader');
    if(hdr) hdr.textContent = '📍 ' + sub + ' — ' + day + ' (الحصة ' + (idx + 1) + ') • الصف ' + (ad.grade || '2') + ' (' + (ad.section || 'أ') + ')';
    if($('lpLastPage')) $('lpLastPage').value = cur.lastPage || '';
    if($('lpLastLesson')) $('lpLastLesson').value = cur.lastLesson || '';
    if($('lpNotes')) $('lpNotes').value = cur.notes || '';
    if($('lpNextPlan')) $('lpNextPlan').value = cur.nextPlan || '';
    renderLessonProgressHistory(_lpKey);
    openModal('lessonProgressModal');
  }
  function saveLessonProgress(){
    clickSfx();
    var ad = getApp(); if(!ad || !_lpKey) return;
    ensureProData();
    var parts = _lpKey.split('_'), day = parts[0], idx = parseInt(parts[1], 10);
    var sub = (ad.schedule && ad.schedule[day] && ad.schedule[day][idx]) || ('الحصة ' + (idx + 1));
    var entry = {
      subject: sub, day: day, period: idx + 1, grade: ad.grade || '2', section: ad.section || 'أ', date: todayKey(),
      lastPage: ($('lpLastPage') && $('lpLastPage').value || '').trim(),
      lastLesson: ($('lpLastLesson') && $('lpLastLesson').value || '').trim(),
      notes: ($('lpNotes') && $('lpNotes').value || '').trim(),
      nextPlan: ($('lpNextPlan') && $('lpNextPlan').value || '').trim()
    };
    var prev = ad.lessonProgress[_lpKey] || {};
    var history = Array.isArray(prev.history) ? prev.history.slice(0, 14) : [];
    history.unshift(entry);
    ad.lessonProgress[_lpKey] = Object.assign({}, entry, { history: history });
    try { saveData(); } catch(e){}
    if(typeof renderProSchedule === 'function') renderProSchedule();
    refreshProDashboard();
    closeModal('lessonProgressModal');
    okSfx(); toast('📍 تم حفظ موضع الدرس «أين وصلنا؟»');
  }
  function renderLessonProgressHistory(key){
    var box = $('lpHistoryList'); if(!box) return;
    var ad = getApp();
    var hist = (ad && ad.lessonProgress && ad.lessonProgress[key] && ad.lessonProgress[key].history) || [];
    if(!hist.length){ box.innerHTML = '<div style="font-size:.76rem;color:var(--text-light);text-align:center;">لا يوجد سجل سابق لهذه الحصة</div>'; return; }
    box.innerHTML = hist.slice(0, 5).map(function(h){
      return '<div style="padding:8px 10px;border:1px solid var(--border);border-radius:10px;background:var(--surface);margin-bottom:6px;font-size:.76rem;">' +
        '<div style="font-weight:800;color:var(--primary);">📅 ' + safeEsc(h.date) + (h.lastPage ? ' • صـ ' + safeEsc(h.lastPage) : '') + '</div>' +
        (h.lastLesson ? '<div><b>الدرس:</b> ' + safeEsc(h.lastLesson) + '</div>' : '') +
        (h.nextPlan ? '<div><b>القادم:</b> ' + safeEsc(h.nextPlan) + '</div>' : '') + '</div>';
    }).join('');
  }

  /* 12. الأدوات الصفية: القرعة + المؤقت + البروجيكتور */
  function getEligibleDrawStudents(){
    var ad = getApp(), t = getTerm();
    var all = (ad && ad.students) ? ad.students.slice() : [];
    var excludeAbsent = $('ctExcludeAbsentChk') ? $('ctExcludeAbsentChk').checked : true;
    if(excludeAbsent){
      var todayAtt = (t.attendance && t.attendance[todayKey()]) || {};
      all = all.filter(function(s){ return todayAtt[s.id] !== 'absent' && todayAtt[s.id] !== 'excused'; });
    }
    return all;
  }
  function renderDrawStatus(){
    ensureProData();
    var ad = getApp(); if(!ad) return;
    var eligible = getEligibleDrawStudents(), drawnSet = Object.create(null);
    (ad.drawRoundIds || []).forEach(function(id){ drawnSet[id] = true; });
    var remaining = eligible.filter(function(s){ return !drawnSet[s.id]; });
    var st = $('ctDrawCounter');
    if(st) st.textContent = 'المتبقي في هذه الجولة: ' + remaining.length + ' من ' + eligible.length + ' طالب مؤهل';
  }
  function runSmartDraw(targetElId){
    clickSfx(); ensureProData();
    var ad = getApp(); if(!ad) return;
    var eligible = getEligibleDrawStudents();
    if(!eligible.length){ warnSfx(); toast('⚠️ لا يوجد طلاب مؤهلون للقرعة'); return; }
    var noRepeat = $('ctNoRepeatChk') ? $('ctNoRepeatChk').checked : true;
    var pool = eligible;
    if(noRepeat){
      var drawnSet = Object.create(null);
      (ad.drawRoundIds || []).forEach(function(id){ drawnSet[id] = true; });
      pool = eligible.filter(function(s){ return !drawnSet[s.id]; });
      if(!pool.length){ ad.drawRoundIds = []; pool = eligible; toast('🔄 اكتملت القائمة — بدأت جولة جديدة تلقائياً'); }
    }
    var winner = pool[Math.floor(Math.random() * pool.length)];
    if(noRepeat && ad.drawRoundIds.indexOf(winner.id) === -1){ ad.drawRoundIds.push(winner.id); try { saveData(); } catch(e){} }
    var el = $(targetElId || 'ctDrawWinnerBox');
    if(el){
      el.style.display = 'block';
      el.innerHTML = '<div style="font-size:.82rem;opacity:.85;">🎉 الطالب المختار</div><div style="font-size:1.55rem;font-weight:900;margin-top:4px;">' + safeEsc(winner.name) + '</div>';
    }
    okSfx(); renderDrawStatus();
    return winner;
  }
  function resetSmartDraw(){
    clickSfx();
    var ad = getApp(); if(!ad) return;
    ad.drawRoundIds = []; try { saveData(); } catch(e){}
    var el = $('ctDrawWinnerBox'); if(el) el.style.display = 'none';
    renderDrawStatus(); toast('🔄 تمت إعادة بدء القرعة');
  }

  var _ctSec = 120, _ctInit = 120, _ctInt = null;
  function renderClassroomTimer(){
    var txt = String(Math.floor(_ctSec / 60)).padStart(2,'0') + ':' + String(_ctSec % 60).padStart(2,'0');
    ['ctTimerDisplay','sbTimerBigDisplay'].forEach(function(id){ var el = $(id); if(el) el.textContent = txt; });
    var ring = $('ctTimerRing');
    if(ring){
      var circ = 2 * Math.PI * 52, frac = _ctInit > 0 ? (_ctSec / _ctInit) : 0;
      ring.setAttribute('stroke-dasharray', circ.toFixed(1));
      ring.setAttribute('stroke-dashoffset', (circ * (1 - frac)).toFixed(1));
    }
  }
  function setClassroomTimerPreset(sec){
    clickSfx(); clearInterval(_ctInt); _ctInt = null;
    _ctSec = Math.max(5, parseInt(sec, 10) || 60); _ctInit = _ctSec;
    renderClassroomTimer();
    var btn = $('ctTimerStartPauseBtn'); if(btn) btn.textContent = '▶️ بدء';
  }
  function toggleClassroomTimer(){
    clickSfx();
    var btn = $('ctTimerStartPauseBtn');
    if(_ctInt){ clearInterval(_ctInt); _ctInt = null; if(btn) btn.textContent = '▶️ استئناف'; return; }
    if(_ctSec <= 0) _ctSec = _ctInit || 60;
    if(btn) btn.textContent = '⏸️ إيقاف مؤقت';
    _ctInt = setInterval(function(){
      _ctSec--; renderClassroomTimer();
      if(_ctSec <= 0){
        clearInterval(_ctInt); _ctInt = null;
        if(btn) btn.textContent = '▶️ بدء';
        try { if(typeof soundBell === 'function') soundBell(); } catch(e){}
        toast('🔔 انتهى وقت المؤقت الصفي!');
      }
    }, 1000);
  }
  function resetClassroomTimer(){
    clickSfx(); clearInterval(_ctInt); _ctInt = null; _ctSec = _ctInit;
    renderClassroomTimer();
    var btn = $('ctTimerStartPauseBtn'); if(btn) btn.textContent = '▶️ بدء';
  }
  function switchSmartBoardTab(tab){
    clickSfx();
    ['clock','honors','draw','timer'].forEach(function(k){
      var p = $('sbPanel_' + k); if(p) p.style.display = (k === tab) ? 'block' : 'none';
      var b = $('sbTab_' + k); if(b) b.classList.toggle('active', k === tab);
    });
    if(tab === 'honors') renderSmartBoardHonors();
    if(tab === 'timer') renderClassroomTimer();
  }
  function renderSmartBoardHonors(){
    var box = $('sbHonorsList'); if(!box) return;
    var ad = getApp(), list = (ad && ad.students) ? ad.students.slice() : [];
    if(!list.length){ box.innerHTML = 'لا يوجد طلاب بعد'; return; }
    var ranked = list.map(function(s){
      var m = computeStudentMetrics(s.id);
      return { name: s.name, score: (m.behAvg || 0) + ((ad.rewardsWallet && ad.rewardsWallet[s.id]) || 0) * 2 };
    }).sort(function(a,b){ return b.score - a.score; }).slice(0, 5);
    var medals = ['🥇','🥈','🥉','⭐','🌟'];
    box.innerHTML = ranked.map(function(r, i){
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #E2E8F0;font-size:1.15rem;font-weight:800;"><span>' + medals[i] + ' ' + safeEsc(r.name) + '</span><span style="color:var(--primary);">' + r.score + '</span></div>';
    }).join('');
  }

  /* 13. خريطة المقاعد المطوّرة */
  var _dragSeatKey = null, _seatActionSid = null;
  function swapSeats(fromKey, toKey){
    if(!fromKey || !toKey || fromKey === toKey) return;
    var ad = getApp(); if(!ad || !ad.seatingChart || !ad.seatingChart.seats) return;
    var seats = ad.seatingChart.seats, tmp = seats[toKey];
    if(seats[fromKey]) seats[toKey] = seats[fromKey]; else delete seats[toKey];
    if(tmp) seats[fromKey] = tmp; else delete seats[fromKey];
    try { saveData(); } catch(e){}
    if(typeof renderSeatingChart === 'function') renderSeatingChart();
    okSfx(); toast('🪑 تم تبديل المقاعد دون فقدان أي سجل');
  }
  function openSeatQuickAction(sid){
    clickSfx();
    var ad = getApp(); if(!ad) return;
    var s = (ad.students || []).find(function(x){ return x.id === sid; }); if(!s) return;
    _seatActionSid = sid;
    if($('seatQuickStudentName')) $('seatQuickStudentName').textContent = '🪑 ' + s.name;
    var t = getTerm(), curAtt = (t.attendance && t.attendance[todayKey()] && t.attendance[todayKey()][sid]) || '';
    var mapAr = { present: 'حاضر ✓', absent: 'غائب ❌', late: 'متأخر ⏰', excused: 'بعذر 📝' };
    if($('seatQuickAttStatus')) $('seatQuickAttStatus').textContent = 'حضور اليوم: ' + (mapAr[curAtt] || 'لم يُرصد');
    if($('seatQuickPtsVal')) $('seatQuickPtsVal').textContent = 'نقاط الرصيد: ' + ((ad.rewardsWallet && ad.rewardsWallet[sid]) || 0);
    if($('seatQuickNoteInput')) $('seatQuickNoteInput').value = '';
    openModal('seatQuickActionModal');
  }
  function seatMarkAttendance(status){
    if(!_seatActionSid) return;
    var t = getTerm(), d = todayKey();
    if(!t.attendance) t.attendance = {};
    if(!t.attendance[d]) t.attendance[d] = {};
    t.attendance[d][_seatActionSid] = status;
    try { if(typeof invalidateAbsenceCache === 'function') invalidateAbsenceCache(); saveData(); if(typeof updateStats === 'function') updateStats(); } catch(e){}
    if(typeof renderSeatingChart === 'function') renderSeatingChart();
    refreshProDashboard(); openSeatQuickAction(_seatActionSid);
    okSfx(); toast('✅ تم تسجيل الحضور من المقعد');
  }
  function seatAdjustPoints(delta){
    if(!_seatActionSid) return;
    var ad = getApp(); if(!ad) return;
    if(!ad.rewardsWallet) ad.rewardsWallet = {};
    ad.rewardsWallet[_seatActionSid] = Math.max(0, (ad.rewardsWallet[_seatActionSid] || 0) + delta);
    try { saveData(); } catch(e){}
    openSeatQuickAction(_seatActionSid);
    okSfx(); toast(delta > 0 ? '⭐ +1 نقطة مشاركة' : '➖ تم خصم نقطة');
  }
  function seatSetQuickBehavior(score){
    if(!_seatActionSid) return;
    var t = getTerm(), day = (typeof getTodayArabicDayName === 'function') ? getTodayArabicDayName() : 'الأحد';
    if(['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس'].indexOf(day) < 0){ toast('⚠️ اليوم عطلة — لا يُرصد السلوك'); return; }
    if(!t.behaviorWeeklyArchive) t.behaviorWeeklyArchive = { current: {}, previous: {} };
    if(!t.behaviorWeeklyArchive.current[day]) t.behaviorWeeklyArchive.current[day] = {};
    t.behaviorWeeklyArchive.current[day][_seatActionSid] = score;
    if(!t.behavior) t.behavior = {};
    t.behavior[_seatActionSid] = score;
    try { saveData(); } catch(e){}
    okSfx(); toast('⭐ تم رصد السلوك (' + score + ')');
  }
  function seatSaveQuickNote(){
    if(!_seatActionSid) return;
    var txt = ($('seatQuickNoteInput') && $('seatQuickNoteInput').value || '').trim();
    if(!txt){ warnSfx(); toast('⚠️ اكتب ملاحظة أولاً'); return; }
    var ad = getApp(), s = (ad.students || []).find(function(x){ return x.id === _seatActionSid; }); if(!s) return;
    if(!Array.isArray(s.contactLog)) s.contactLog = [];
    s.contactLog.push({ date: todayKey(), type: 'note', body: txt });
    try { saveData(); } catch(e){}
    $('seatQuickNoteInput').value = '';
    okSfx(); toast('📌 تم حفظ الملاحظة بملف الطالب');
  }

  /* 14. التقويم الدراسي */
  var _calYear = new Date().getFullYear(), _calMonth = new Date().getMonth();
  var MONTHS_AR = ['كانون الثاني','شباط','آذار','نيسان','أيار','حزيران','تموز','آب','أيلول','تشرين الأول','تشرين الثاني','كانون الأول'];
  function renderAcademicCalendar(){
    ensureProData();
    var grid = $('calGridContainer'), lbl = $('calMonthLabel'), listBox = $('calUpcomingList');
    if(!grid || !lbl) return;
    lbl.textContent = MONTHS_AR[_calMonth] + ' ' + _calYear;
    var ad = getApp(), t = getTerm(), byDate = Object.create(null);
    function addEv(d, title, kind){ if(!d) return; if(!byDate[d]) byDate[d] = []; byDate[d].push({ title: title, kind: kind, date: d }); }
    Object.keys(ad.officialHolidays || {}).forEach(function(d){ addEv(d, ad.officialHolidays[d], 'holiday'); });
    Object.keys(t.curriculum || {}).forEach(function(sub){ var ed = t.curriculum[sub] && t.curriculum[sub].examDate; if(ed) addEv(ed, 'امتحان ' + sub, 'exam'); });
    Object.keys(t.homework || {}).forEach(function(d){ if(t.homework[d] && t.homework[d].lesson) addEv(d, 'واجب: ' + t.homework[d].lesson, 'hw'); });
    (ad.calendarEvents || []).forEach(function(ev){ addEv(ev.date, ev.title, ev.kind || 'event'); });

    var dows = ['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'];
    var html = dows.map(function(d){ return '<div class="mz-cal-dow">' + d + '</div>'; }).join('');
    var firstDow = new Date(_calYear, _calMonth, 1).getDay(), daysInMonth = new Date(_calYear, _calMonth + 1, 0).getDate(), today = todayKey();
    for(var e = 0; e < firstDow; e++) html += '<div class="mz-cal-day empty"></div>';
    for(var day = 1; day <= daysInMonth; day++){
      var ds = _calYear + '-' + String(_calMonth + 1).padStart(2,'0') + '-' + String(day).padStart(2,'0');
      var evs = byDate[ds] || [];
      html += '<div class="mz-cal-day' + (ds === today ? ' today' : '') + '" onclick="MalazPro.selectCalendarDay(\'' + ds + '\')"><div style="font-weight:800;">' + day + '</div>' +
        evs.slice(0, 2).map(function(ev){ return '<div class="mz-cal-pill ev-' + ev.kind + '">' + safeEsc(ev.title) + '</div>'; }).join('') + '</div>';
    }
    grid.innerHTML = html;
    if(listBox){
      var upcoming = [];
      Object.keys(byDate).sort().forEach(function(d){ if(d >= today) byDate[d].forEach(function(ev){ upcoming.push(ev); }); });
      listBox.innerHTML = upcoming.length
        ? upcoming.slice(0, 10).map(function(ev){ return '<div class="list-item" style="padding:9px 12px;"><span><span class="mz-cal-pill ev-' + ev.kind + '" style="margin-inline-end:6px;">' + safeEsc(ev.date) + '</span><b>' + safeEsc(ev.title) + '</b></span></div>'; }).join('')
        : '<div style="text-align:center;color:var(--text-light);font-size:.8rem;padding:10px;">لا توجد مواعيد قادمة — أضف امتحاناً أو مناسبة</div>';
    }
  }
  function shiftCalendarMonth(delta){
    clickSfx(); _calMonth += delta;
    if(_calMonth < 0){ _calMonth = 11; _calYear--; }
    if(_calMonth > 11){ _calMonth = 0; _calYear++; }
    renderAcademicCalendar();
  }
  function addCalendarEvent(){
    clickSfx(); ensureProData();
    var ad = getApp(); if(!ad) return;
    var date = ($('calEvDate') && $('calEvDate').value || '').trim();
    var title = ($('calEvTitle') && $('calEvTitle').value || '').trim();
    var kind = ($('calEvKind') && $('calEvKind').value) || 'event';
    if(!date || !title){ warnSfx(); toast('⚠️ أدخل التاريخ وعنوان الحدث'); return; }
    ad.calendarEvents.push({ id: 'cev_' + Date.now(), date: date, title: title, kind: kind });
    $('calEvTitle').value = '';
    try { saveData(); } catch(e){}
    renderAcademicCalendar(); okSfx(); toast('📅 تمت إضافة الحدث إلى التقويم');
  }

  /* 15. مركز الإشعارات */
  function getUnifiedNotifications(){
    ensureProData();
    var ad = getApp(); if(!ad) return [];
    var doneMap = ad.notificationsDone || {}, items = [];
    computeSmartRadarAlerts().forEach(function(a){
      items.push({ id: a.id, icon: a.icon, title: a.title, sub: a.sub, action: a.action, done: !!doneMap[a.id] });
    });
    (ad.reminders || []).forEach(function(r){
      var rid = 'rem_' + r.id;
      items.push({ id: rid, icon: '⏰', title: 'تذكير (' + r.time + '): ' + r.title, sub: 'تذكير مجدول', action: "openReminderModal()", done: !!doneMap[rid] });
    });
    if(!ad.lastBackupDate && (ad.students || []).length){
      items.push({ id: 'bk_first', icon: '💾', title: 'لم تُحفظ نسخة احتياطية بعد', sub: 'احفظ نسخة احتياطية لحماية بيانات الصف', action: "shareBackupFile()", done: !!doneMap['bk_first'] });
    }
    return items;
  }
  function openNotificationsCenter(){ clickSfx(); renderNotificationsCenter(); openModal('notificationsCenterModal'); }
  function renderNotificationsCenter(){
    var box = $('notifCenterList'); if(!box) return;
    var items = getUnifiedNotifications();
    if(!items.length){ box.innerHTML = '<div style="text-align:center;padding:20px;color:var(--success);font-weight:800;">✅ كل شيء على ما يرام — لا توجد إشعارات معلّقة</div>'; return; }
    box.innerHTML = items.map(function(it){
      return '<div class="list-item" style="padding:10px 12px;opacity:' + (it.done ? '0.55' : '1') + ';">' +
        '<div style="flex:1;cursor:pointer;" onclick="closeModal(\'notificationsCenterModal\'); ' + it.action + '">' +
          '<div style="font-weight:800;font-size:.84rem;' + (it.done ? 'text-decoration:line-through;' : '') + '">' + it.icon + ' ' + safeEsc(it.title) + '</div>' +
          '<div style="font-size:.72rem;color:var(--text-light);">' + safeEsc(it.sub) + '</div></div>' +
        '<button type="button" class="btn btn-sm ' + (it.done ? 'btn-outline' : 'btn-success') + '" onclick="MalazPro.toggleNotifDone(\'' + jsq(it.id) + '\')">' + (it.done ? '↩' : '✓ إنجاز') + '</button></div>';
    }).join('');
  }
  function toggleNotifDone(id){
    clickSfx();
    var ad = getApp(); if(!ad) return; ensureProData();
    ad.notificationsDone[id] = !ad.notificationsDone[id];
    try { saveData(); } catch(e){}
    renderNotificationsCenter(); refreshProDashboard();
  }

  /* 16. إدارة المرفقات (IndexedDB) */
  var _attCtx = { scope: 'general', refId: 'all', label: 'جميع المرفقات' };
  function openAttDb(){
    return new Promise(function(resolve, reject){
      if(!window.indexedDB){ reject(new Error('no-idb')); return; }
      var req = indexedDB.open('malaz_attachments_db', 1);
      req.onupgradeneeded = function(e){ var db = e.target.result; if(!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' }); };
      req.onsuccess = function(){ resolve(req.result); };
      req.onerror = function(){ reject(req.error); };
    });
  }
  async function idbPutFile(id, blob){
    var db = await openAttDb();
    return new Promise(function(res, rej){ var tx = db.transaction('files', 'readwrite'); tx.objectStore('files').put({ id: id, blob: blob }); tx.oncomplete = function(){ res(true); }; tx.onerror = function(){ rej(tx.error); }; });
  }
  async function idbGetFile(id){
    var db = await openAttDb();
    return new Promise(function(res, rej){ var tx = db.transaction('files', 'readonly'); var rq = tx.objectStore('files').get(id); rq.onsuccess = function(){ res(rq.result ? rq.result.blob : null); }; rq.onerror = function(){ rej(rq.error); }; });
  }
  async function idbDelFile(id){
    try { var db = await openAttDb(); db.transaction('files', 'readwrite').objectStore('files').delete(id); } catch(e){}
  }
  async function collectAttachmentFiles(multi){
    var out = {}, accounts = (multi && multi.accounts) || {}, missing = 0;
    for(var k in accounts){
      var list = (accounts[k] && accounts[k].attachments) || [];
      for(var i = 0; i < list.length; i++){
        try {
          var blob = await idbGetFile(list[i].id);
          if(!blob){ missing++; continue; }
          out[list[i].id] = await new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(r.result); }; r.onerror = function(){ rej(r.error); }; r.readAsDataURL(blob); });
        } catch(e){ missing++; }
      }
    }
    if(missing) toast('⚠️ ' + missing + ' من المرفقات غير موجودة على هذا الجهاز ولم تدخل النسخة');
    return out;
  }
  async function restoreAttachmentFiles(files){
    var failed = 0;
    for(var id in files){
      try {
        var m = /^data:([^,]*?);base64,(.*)$/.exec(String(files[id]));
        if(!m) throw new Error('bad-data');
        var bin = atob(m[2]), bytes = new Uint8Array(bin.length);
        for(var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        await idbPutFile(id, new Blob([bytes], { type: m[1] }));
      } catch(e){ failed++; }
    }
    return failed;
  }
  function openAttachmentsModal(scope, refId, label){
    clickSfx(); ensureProData();
    _attCtx = { scope: scope || 'general', refId: refId || 'all', label: label || 'المرفقات والملفات' };
    if($('attModalTitle')) $('attModalTitle').textContent = '📎 ' + _attCtx.label;
    renderAttachmentsList(); openModal('attachmentsModal');
  }
  function renderAttachmentsList(){
    var box = $('attListContainer'); if(!box) return;
    var ad = getApp(), all = (ad && ad.attachments) || [];
    var filtered = (_attCtx.refId === 'all') ? all : all.filter(function(a){ return a.scope === _attCtx.scope && a.refId === _attCtx.refId; });
    if(!filtered.length){ box.innerHTML = '<div style="text-align:center;color:var(--text-light);font-size:.82rem;padding:16px;">لا توجد مرفقات بعد — يمكنك إرفاق صور أو ملفات PDF</div>'; return; }
    box.innerHTML = filtered.slice().reverse().map(function(a){
      var sizeTxt = (window.MalazFiles && MalazFiles.humanSize) ? MalazFiles.humanSize(a.size || 0) : '';
      return '<div class="list-item" style="padding:9px 12px;"><div style="flex:1;min-width:120px;"><div style="font-weight:800;font-size:.82rem;">📄 ' + safeEsc(a.name) + '</div>' +
        '<div style="font-size:.7rem;color:var(--text-light);">' + safeEsc(a.date || '') + (sizeTxt ? ' • ' + sizeTxt : '') + (a.note ? ' • ' + safeEsc(a.note) : '') + '</div></div>' +
        '<div style="display:flex;gap:5px;"><button type="button" class="btn btn-sm btn-primary" onclick="MalazPro.downloadAttachment(\'' + jsq(a.id) + '\')">فتح / حفظ</button>' +
        '<button type="button" class="btn btn-sm btn-danger" onclick="MalazPro.deleteAttachment(\'' + jsq(a.id) + '\')">✕</button></div></div>';
    }).join('');
  }
  async function handleAttachmentUpload(ev){
    var file = ev.target && ev.target.files && ev.target.files[0]; if(!file) return;
    if(file.size > 15 * 1024 * 1024){ warnSfx(); toast('⚠️ الحد الأقصى للمرفق 15 م.ب'); ev.target.value = ''; return; }
    var id = 'att_' + Date.now();
    try {
      await idbPutFile(id, file);
      var ad = getApp(); ensureProData();
      var note = ($('attNoteInput') && $('attNoteInput').value || '').trim();
      ad.attachments.push({ id: id, scope: _attCtx.scope, refId: _attCtx.refId, name: file.name, type: file.type, size: file.size, note: note, date: todayKey() });
      if($('attNoteInput')) $('attNoteInput').value = '';
      saveData(); renderAttachmentsList(); okSfx(); toast('📎 تم حفظ المرفق بنجاح');
    } catch(e){ warnSfx(); toast('⚠️ تعذّر حفظ المرفق على الجهاز'); }
    ev.target.value = '';
  }
  async function downloadAttachment(id){
    clickSfx();
    var ad = getApp(), meta = (ad && ad.attachments || []).find(function(a){ return a.id === id; });
    try {
      var blob = await idbGetFile(id);
      if(!blob){ warnSfx(); toast('⚠️ الملف محفوظ على جهاز آخر أو تم حذفه'); return; }
      if(window.MalazFiles && MalazFiles.download) MalazFiles.download(blob, (meta && meta.name) || 'attachment');
    } catch(e){ warnSfx(); toast('⚠️ تعذّر فتح المرفق'); }
  }
  async function deleteAttachment(id){
    clickSfx();
    var ad = getApp(); if(!ad) return;
    ad.attachments = (ad.attachments || []).filter(function(a){ return a.id !== id; });
    await idbDelFile(id);
    try { saveData(); } catch(e){}
    renderAttachmentsList(); toast('🗑️ تم حذف المرفق');
  }

  /* 17. المخطط الدائري SVG في التحليلات */
  function renderProAnalyticsExtras(){
    var box = $('proAnalyticsDonut'); if(!box) return;
    var ad = getApp(), t = getTerm();
    if(!ad || !ad.students || !ad.students.length || typeof OFFICIAL_SUBJECTS === 'undefined'){
      box.innerHTML = '<div style="text-align:center;color:var(--text-light);font-size:.82rem;">أضف درجات المواد لعرض توزيع الأداء الدائري</div>'; return;
    }
    var palette = ['#1A7F73','#2563EB','#7C3AED','#D97706','#DB2777','#0EA5E9'], items = [];
    OFFICIAL_SUBJECTS.forEach(function(sub){
      var sum = 0, cnt = 0;
      ad.students.forEach(function(s){ var v = parseFloat(t.exams && t.exams[s.id] && t.exams[s.id][sub.key]); if(!isNaN(v)){ sum += v; cnt++; } });
      if(cnt) items.push({ label: sub.shortName, val: Math.round(sum / cnt) });
    });
    if(!items.length){ box.innerHTML = '<div style="text-align:center;color:var(--text-light);font-size:.82rem;">لم تُرصد درجات امتحانات بعد لعرض التوزيع الدائري</div>'; return; }
    items = items.slice(0, 6);
    var total = items.reduce(function(a,b){ return a + b.val; }, 0) || 1;
    var r = 48, cx = 64, cy = 64, circ = 2 * Math.PI * r, offset = 0;
    var slices = items.map(function(it, idx){
      var len = (it.val / total) * circ, col = palette[idx % palette.length];
      var s = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="transparent" stroke="' + col + '" stroke-width="20" stroke-dasharray="' + len.toFixed(1) + ' ' + circ.toFixed(1) + '" stroke-dashoffset="' + (-offset).toFixed(1) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>';
      offset += len; return s;
    }).join('');
    var legend = items.map(function(it, idx){ return '<div class="mz-legend-item"><span class="mz-legend-dot" style="background:' + palette[idx % palette.length] + ';"></span><span>' + safeEsc(it.label) + ': ' + it.val + '%</span></div>'; }).join('');
    box.innerHTML = '<div class="mz-donut-wrap"><svg width="130" height="130" viewBox="0 0 128 128">' + slices + '<text x="64" y="68" text-anchor="middle" font-size="13" font-weight="800" fill="var(--text)">' + Math.round(total / items.length) + '%</text></svg><div class="mz-legend-list">' + legend + '</div></div>';
  }

  /* 18. ألقاب شهادة «نجم الأسبوع» */
  function applyStarCertPreset(preset){
    clickSfx();
    var map = {
      spelling: { title: 'شهادة نجم الأسبوع — بطل الإملاء', badge: 'بطل الإملاء', icon: '✏️', body: 'تقديراً لتفوقه المتميز وإتقانه لمهارات الإملاء والخط هذا الأسبوع، سائلين الله له دوام التقدم والنجاح.' },
      reading:  { title: 'شهادة نجم الأسبوع — نجم القراءة', badge: 'نجم القراءة', icon: '📖', body: 'تقديراً لقراءته المتقنة وفصاحته وحرصه المتميز في حصص القراءة هذا الأسبوع.' },
      behavior: { title: 'شهادة نجم الأسبوع — بطل السلوك', badge: 'بطل السلوك', icon: '⭐', body: 'تقديراً لأخلاقه الرفيعة والتزامه وانضباطه وتعاونه الإيجابي داخل الصف طوال الأسبوع.' },
      distinguished: { title: 'شهادة نجم الأسبوع — الطالب المتميز', badge: 'الطالب المتميز', icon: '🏆', body: 'تقديراً لتميزه الشامل واجتهاده ومشاركته الفاعلة في جميع الأنشطة الصفية.' },
      custom:   { title: 'شهادة تقدير — نجم الأسبوع', badge: '', icon: '🌟', body: '' }
    };
    var p = map[preset] || map.distinguished;
    if($('certTitleInput')) $('certTitleInput').value = p.title;
    if($('certBadgeInput')) $('certBadgeInput').value = p.badge;
    if($('certIconInput')) $('certIconInput').value = p.icon;
    if(p.body && $('certBodyInput')) $('certBodyInput').value = p.body;
    if(preset === 'custom' && $('certBadgeInput')) $('certBadgeInput').focus();
    toast('🌟 تم تجهيز قالب: ' + (p.badge || 'لقب مخصص'));
  }

  /* 19. مزامنة عناصر الإعدادات */
  function syncAppearanceControls(){
    var p = readPrefs();
    THEMES.forEach(function(t){ var el = $('themeDot_' + t.id); if(el) el.classList.toggle('active', p.theme === t.id); });
    ['sm','md','lg'].forEach(function(sz){ var b = $('fontBtn_' + sz); if(b) b.classList.toggle('active', p.fontSize === sz); });
    var ad = getApp(), g = (ad && ad.teacherGender === 'female') ? 'female' : 'male';
    if($('genderBtn_male')) $('genderBtn_male').classList.toggle('active', g === 'male');
    if($('genderBtn_female')) $('genderBtn_female').classList.toggle('active', g === 'female');
    var lockSt = $('settingsPinLockHint');
    if(lockSt){ var cfg = getLockConfig(); lockSt.textContent = cfg.enabled ? 'مفعّل — بيانات الطلاب محمية برمز PIN' : 'غير مفعّل (اختياري)'; }
  }

  /* 20. ربط التعديلات مع الدوال القائمة دون كسر التوافق */
  function hookExistingFunctions(){
    if(typeof window.toggleDarkMode === 'function' && !window.toggleDarkMode.__proWrapped){
      var origDark = window.toggleDarkMode;
      window.toggleDarkMode = function(){ origDark.apply(this, arguments); var ad = getApp(); setDarkModePro(!!(ad && ad.darkMode)); };
      window.toggleDarkMode.__proWrapped = true;
    }
    if(typeof window.copyRecoveryCode === 'function'){
      window.copyRecoveryCode = function(){
        var codeEl = $('secRecCode'), t = (codeEl && codeEl.textContent || '').trim();
        if(!t) return;
        copyTextUnified(t).then(function(r){ toast(r && r.ok ? '📋 تم نسخ الرمز بنجاح' : '⚠️ تعذّر النسخ، يرجى كتابة الرمز يدوياً'); });
      };
    }
    if(typeof window.updateAppUI === 'function' && !window.updateAppUI.__proWrapped){
      var origUpdate = window.updateAppUI;
      window.updateAppUI = function(){
        ensureProData();
        var ad = getApp();
        if(ad && ad.uiPrefs) applyUiPrefs({ theme: ad.uiPrefs.theme || readPrefs().theme, mode: ad.darkMode ? 'dark' : 'light', fontSize: ad.uiPrefs.fontSize || readPrefs().fontSize }, false);
        origUpdate.apply(this, arguments);
        refreshProDashboard();
      };
      window.updateAppUI.__proWrapped = true;
    }
    if(typeof window.navigateTo === 'function' && !window.navigateTo.__proWrapped){
      var origNav = window.navigateTo;
      window.navigateTo = function(id){
        origNav.apply(this, arguments);
        if(id === 'homePage') refreshProDashboard();
        if(id === 'settingsPage') syncAppearanceControls();
        if(id === 'analyticsPage') renderProAnalyticsExtras();
        if(id === 'academicCalendarPage') renderAcademicCalendar();
        if(id === 'classroomToolsPage'){ renderDrawStatus(); renderClassroomTimer(); }
        if(id === 'smartBoardPage'){
          if(!document.body.classList.contains('privacy-on')){
            document.body.classList.add('privacy-on');
            window.__sbAutoPrivacy = true;
            var b = $('sbPrivacyBtn'); if(b) b.textContent = '🙈 الخصوصية مفعّلة';
          }
          renderSmartBoardHonors(); renderClassroomTimer();
        } else if(window.__sbAutoPrivacy){
          window.__sbAutoPrivacy = false;
          var savedPriv = false;
          try { savedPriv = localStorage.getItem('malaz_privacy') === '1'; } catch(e){}
          if(!savedPriv) document.body.classList.remove('privacy-on');
        }
      };
      window.navigateTo.__proWrapped = true;
    }
    if(typeof window.renderStudents === 'function' && !window.renderStudents.__proWrapped){
      var origRenderStu = window.renderStudents;
      window.renderStudents = function(){
        origRenderStu.apply(this, arguments);
        var ad = getApp(); if(!ad) return;
        var map = Object.create(null); (ad.students || []).forEach(function(s){ map[s.id] = s; });
        var lvlFilter = window._studentLevelFilter || 'all';
        document.querySelectorAll('#studentsListContainer .stu-collapsible').forEach(function(card){
          var sid = card.getAttribute('data-sid'), s = map[sid]; if(!s) return;
          var lvlKey = s.level || 'average';
          if(lvlFilter !== 'all' && lvlKey !== lvlFilter){ card.style.display = 'none'; return; }
          var body = card.querySelector('.stu-body');
          if(body && !body.querySelector('.mz-pro-stu-bar')){
            var lvl = LEVEL_META[lvlKey] || LEVEL_META.average;
            var bar = document.createElement('div');
            bar.className = 'mz-pro-stu-bar';
            bar.style.cssText = 'display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin:6px 0;';
            bar.innerHTML = '<span class="level-pill ' + lvl.cls + '">' + lvl.icon + ' ' + lvl.label + '</span>' +
              '<button type="button" class="btn btn-sm btn-primary" style="padding:4px 10px;font-size:.74rem;" onclick="MalazPro.openStudentProfile(\'' + jsq(sid) + '\')">📊 ملف الطالب والتقرير الأسبوعي</button>';
            body.insertBefore(bar, body.firstChild);
          }
        });
      };
      window.renderStudents.__proWrapped = true;
    }
    if(typeof window.renderProSchedule === 'function' && !window.renderProSchedule.__proWrapped){
      var origSched = window.renderProSchedule;
      window.renderProSchedule = function(){
        origSched.apply(this, arguments);
        var ad = getApp(); if(!ad) return; ensureProData();
        document.querySelectorAll('#mainScheduleTable button[onclick^="openBreakReasonModal"]').forEach(function(btn){
          var m = btn.getAttribute('onclick').match(/openBreakReasonModal\('([^']+)',\s*(\d+)\)/);
          if(!m || btn.parentNode.querySelector('.mz-lp-btn')) return;
          var day = m[1], idx = parseInt(m[2], 10);
          var lp = ad.lessonProgress && ad.lessonProgress[day + '_' + idx];
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'btn btn-sm btn-primary mz-lp-btn';
          b.style.cssText = 'font-size:.64rem;padding:2px 5px;margin-top:2px;';
          b.textContent = (lp && lp.lastPage) ? ('📍 صـ ' + lp.lastPage) : '📍 أين وصلنا؟';
          b.onclick = function(){ openLessonProgressModal(day, idx); };
          btn.parentNode.appendChild(b);
        });
      };
      window.renderProSchedule.__proWrapped = true;
    }
    if(typeof window.renderSeatingChart === 'function' && !window.renderSeatingChart.__proWrapped){
      var origSeat = window.renderSeatingChart;
      window.renderSeatingChart = function(){
        origSeat.apply(this, arguments);
        var ad = getApp(), t = getTerm(); if(!ad || !ad.seatingChart) return;
        var todayAtt = (t.attendance && t.attendance[todayKey()]) || {};
        var attCol = { present: '#16A34A', absent: '#DC2626', late: '#D97706', excused: '#7C3AED' };
        document.querySelectorAll('#seatGridContainer .seat-slot').forEach(function(slot){
          var m = (slot.getAttribute('onclick') || '').match(/placeStudentInSeat\('([^']+)'\)/);
          if(!m) return;
          var key = m[1], sid = ad.seatingChart.seats && ad.seatingChart.seats[key];
          slot.setAttribute('data-seat-key', key);
          slot.setAttribute('draggable', sid ? 'true' : 'false');
          if(sid && todayAtt[sid]){
            var dot = document.createElement('span'); dot.className = 'seat-att-dot';
            dot.style.background = attCol[todayAtt[sid]] || '#94A3B8'; slot.appendChild(dot);
          }
          slot.addEventListener('dragstart', function(ev){ _dragSeatKey = key; try { ev.dataTransfer.setData('text/plain', key); } catch(e){} });
          slot.addEventListener('dragover', function(ev){ ev.preventDefault(); slot.classList.add('drag-over'); });
          slot.addEventListener('dragleave', function(){ slot.classList.remove('drag-over'); });
          slot.addEventListener('drop', function(ev){
            ev.preventDefault(); slot.classList.remove('drag-over');
            var from = _dragSeatKey || (ev.dataTransfer && ev.dataTransfer.getData('text/plain'));
            _dragSeatKey = null; if(from) swapSeats(from, key);
          });
          if(sid){
            slot.onclick = function(ev){
              if(ev.target && ev.target.classList && ev.target.classList.contains('seat-remove')) return;
              if(typeof selectedSeatStudentId !== 'undefined' && selectedSeatStudentId) placeStudentInSeat(key);
              else openSeatQuickAction(sid);
            };
          }
        });
      };
      window.renderSeatingChart.__proWrapped = true;
    }
    if(typeof window.openPrintPreviewModal === 'function' && !window.openPrintPreviewModal.__proWrapped){
      var origPrintPreview = window.openPrintPreviewModal;
      window.openPrintPreviewModal = function(type){
        window._lastPrintType = type;
        if(type === 'homework' || type === 'behavior'){
          var titleEl = $('printModalHeaderTitle'), bodyEl = $('printSheetBody'), ad = getApp();
          if(titleEl && bodyEl && window.MalazExport && MalazExport._sheets){
            var sh = (type === 'homework') ? MalazExport._sheets.work('homework', 'الواجب المنزلي') : MalazExport._sheets.behavior();
            titleEl.textContent = (type === 'homework') ? 'كشف الواجبات' : 'كشف السلوك والإملاء';
            var th = sh.headers.map(function(h){ return '<th style="border:1px solid #333;padding:6px;background:#1A7F73;color:#fff;">' + safeEsc(h) + '</th>'; }).join('');
            var tb = sh.rows.map(function(r){ return '<tr>' + r.map(function(c){ return '<td style="border:1px solid #333;padding:5px;">' + safeEsc(c == null ? '' : c) + '</td>'; }).join('') + '</tr>'; }).join('');
            bodyEl.innerHTML = '<div style="text-align:center;margin-bottom:12px;"><h2>منصة ملاذ المعلم</h2><h3>' + safeEsc(ad.schoolName || '') + ' — الصف ' + safeEsc(ad.grade || '2') + '</h3><p style="font-size:12px;">' + safeEsc(titleEl.textContent) + ' — أ. ' + safeEsc(ad.teacherName || '') + '</p></div><table style="width:100%;border-collapse:collapse;text-align:center;font-size:11px;"><thead><tr>' + th + '</tr></thead><tbody>' + tb + '</tbody></table>';
            openModal('printPreviewModal');
            return;
          }
        }
        origPrintPreview.apply(this, arguments);
      };
      window.openPrintPreviewModal.__proWrapped = true;
    }
    if(typeof window.triggerNativePrint === 'function'){
      window.triggerNativePrint = function(){
        clickSfx();
        var body = $('printSheetBody'); if(!body) return;
        var type = window._lastPrintType || 'document';
        var landscape = (['exams','schedule','monthlyReport','behavior'].indexOf(type) > -1);
        var fullHtml = '<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="UTF-8"><title>طباعة — منصة ملاذ المعلم</title><style>' +
          '@font-face{font-family:"Cairo";font-weight:400;src:url("fonts/cairo-400.woff2") format("woff2");}' +
          '@font-face{font-family:"Cairo";font-weight:600;src:url("fonts/cairo-600.woff2") format("woff2");}' +
          '@font-face{font-family:"Cairo";font-weight:800;src:url("fonts/cairo-800.woff2") format("woff2");}' +
          '@page{size:A4 ' + (landscape ? 'landscape' : 'portrait') + ';margin:12mm;}' +
          'body{font-family:"Cairo",Tahoma,Arial,sans-serif;direction:rtl;background:#fff;color:#000;padding:8px;line-height:1.6;}' +
          'table{width:100%;border-collapse:collapse;} th,td{border:1px solid #333;padding:5px;text-align:center;}' +
          '</style></head><body>' + body.innerHTML + '</body></html>';
        if(window.MalazPrint && typeof window.MalazPrint.printHtml === 'function'){
          window.MalazPrint.printHtml(fullHtml, { name: 'ملاذ_المعلم_' + type, orientation: landscape ? 'landscape' : 'portrait' });
          return;
        }
        var pWin = window.open('', '_blank', 'width=850,height=650');
        if(!pWin){ warnSfx(); toast('⚠️ الرجاء السماح بالنوافذ المنبثقة في المتصفح'); return; }
        pWin.document.write(fullHtml); pWin.document.close(); pWin.focus();
        setTimeout(function(){ pWin.print(); }, 400);
      };
    }
    window.pauseOrResumeLegacyTimer = function(){
      clickSfx();
      if(typeof timerInterval !== 'undefined' && timerInterval){
        clearInterval(timerInterval); timerInterval = null;
        var b = $('timerStartBtn'); if(b) b.textContent = 'استئناف ▶️';
        toast('⏸️ تم إيقاف المؤقت مؤقتاً');
      } else if(typeof startTimer === 'function'){ startTimer(); }
    };
  }

  function updateHomeSyncBar(){
    try {
      var src = $('syncStatusText');
      var home = $('homeSyncBarText');
      var dot = document.querySelector('.mz-sync-dot');
      var txt = (src && src.textContent) ? src.textContent.trim() : '';
      if(home) home.textContent = (txt && txt !== '—') ? ('المزامنة السحابية: ' + txt) : 'المزامنة السحابية: محفوظة على جهازك وجاهزة';
      if(dot){
        if(/تعذّر|خطأ|كبير/.test(txt)) dot.style.background = '#DC2626';
        else if(/انتظار|جارٍ|لا يوجد اتصال|حدّث|تحديث/.test(txt)) dot.style.background = '#D97706';
        else dot.style.background = '#16A34A';
      }
    } catch(e){}
  }

  function bindLiveSyncObserver(){
    try {
      var src = $('syncStatusText');
      if(!src || src.__mzObserved) return;
      src.__mzObserved = true;
      updateHomeSyncBar();
      if(typeof MutationObserver === 'function'){
        new MutationObserver(updateHomeSyncBar).observe(src, { childList: true, characterData: true, subtree: true });
      }
    } catch(e){}
  }

  function initPro(){
    ensureProData();
    applyUiPrefs(readPrefs(), false);
    hookExistingFunctions();
    refreshProDashboard();
    syncAppearanceControls();
    bindLiveSyncObserver();
    var lockCfg = getLockConfig();
    if(lockCfg.enabled && lockCfg.hash) showAppLockScreen();
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initPro);
  else initPro();

  window.MalazPro = {
    THEMES: THEMES,
    setThemeColor: setThemeColor, setFontSize: setFontSize, setDarkMode: setDarkModePro,
    setTeacherGender: setTeacherGenderPro, getFacelessAvatarSvg: getFacelessAvatarSvg,
    copyTextUnified: copyTextUnified, collectStudentNames: collectStudentNames, copyAllStudentNames: copyAllStudentNames,
    openPinLockSettings: openPinLockSettingsModal, saveAppPinLock: saveAppPinLock, disableAppPinLock: disableAppPinLock,
    showAppLockScreen: showAppLockScreen, onPinPadKey: onPinPadKey, forgotPin: forgotPin, finishPinReset: finishPinReset,
    collectAttachmentFiles: collectAttachmentFiles, restoreAttachmentFiles: restoreAttachmentFiles,
    openQuickSearch: openQuickSearchModal, renderQuickSearch: renderQuickSearchResults,
    setStudentLevel: setStudentLevel, setStudentLevelFilter: setStudentLevelFilter,
    suggestStudentLevel: suggestStudentLevel, sendLevelGroupWhatsApp: sendLevelGroupWhatsApp,
    openStudentProfile: openStudentProfileModal, renderStudentProfileBody: renderStudentProfileBody,
    setProfilePeriod: function(p){ _profilePeriod = p; renderStudentProfileBody(); },
    saveStudentPlan: function(sid){
      var ad = getApp(); if(!ad) return; ensureProData();
      ad.studentPlans[sid] = ($('stuPlanNoteInput') && $('stuPlanNoteInput').value || '').trim();
      try { saveData(); } catch(e){} okSfx(); toast('💾 تم حفظ الخطة والملاحظات');
    },
    sendWeeklyParentReportText: sendWeeklyParentReportText, exportWeeklyParentReportImage: exportWeeklyParentReportImage,
    openLessonProgress: openLessonProgressModal, saveLessonProgress: saveLessonProgress,
    runSmartDraw: runSmartDraw, resetSmartDraw: resetSmartDraw,
    setClassroomTimerPreset: setClassroomTimerPreset, toggleClassroomTimer: toggleClassroomTimer, resetClassroomTimer: resetClassroomTimer,
    switchSmartBoardTab: switchSmartBoardTab,
    openSeatQuickAction: openSeatQuickAction, seatMarkAttendance: seatMarkAttendance,
    seatAdjustPoints: seatAdjustPoints, seatSetQuickBehavior: seatSetQuickBehavior, seatSaveQuickNote: seatSaveQuickNote,
    shiftCalendarMonth: shiftCalendarMonth,
    selectCalendarDay: function(d){ if($('calEvDate')) $('calEvDate').value = d; toast('📅 تم تحديد ' + d); },
    addCalendarEvent: addCalendarEvent,
    openNotificationsCenter: openNotificationsCenter, toggleNotifDone: toggleNotifDone,
    openAttachments: openAttachmentsModal,
    openStudentAttachments: function(sid){
      var ad = getApp();
      var s = (ad && ad.students || []).find(function(x){ return x.id === sid; });
      openAttachmentsModal('student', sid, s ? ('مرفقات الطالب: ' + s.name) : 'مرفقات الطالب');
    },
    handleAttachmentUpload: handleAttachmentUpload,
    downloadAttachment: downloadAttachment, deleteAttachment: deleteAttachment,
    applyStarCertPreset: applyStarCertPreset, computeSmartRadarAlerts: computeSmartRadarAlerts,
    refreshDashboard: refreshProDashboard
  };
})();
