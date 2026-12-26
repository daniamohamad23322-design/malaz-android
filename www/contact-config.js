/* ============================================================
   منصة ملاذ المعلم — ملف إعدادات التواصل المركزية
   لتحديث بيانات التواصل مستقبلاً، عدّلي القيم في كائن MALAZ_CONTACT أدناه فقط،
   وسيتحدّث قسم «تواصل معنا» في الإعدادات ونافذة «حول التطبيق» تلقائياً.
   ملاحظة أمنية: هذا الملف مخصص لبيانات التواصل العامة فقط — لا تضعي فيه أي كلمات مرور أو مفاتيح وصول.
   ============================================================ */
(function(){
  'use strict';

  var CONTACT = Object.freeze({
    email: 'Malaz.teacher2026@gmail.com',
    emailSubject: 'تواصل مع منصة ملاذ المعلم',
    telegramUrl: 'https://t.me/Teacher_Malaz',
    telegramHandle: '@Teacher_Malaz'
  });

  window.MALAZ_CONTACT = CONTACT;

  function buildMailtoUrl(customSubject){
    var subj = (customSubject != null && String(customSubject).trim()) ? String(customSubject).trim() : CONTACT.emailSubject;
    return 'mailto:' + CONTACT.email + '?subject=' + encodeURIComponent(subj);
  }

  function safeTelegramUrl(){
    var u = String(CONTACT.telegramUrl || '').trim();
    return /^https:\/\/(t\.me|telegram\.me)\/[A-Za-z0-9_+/.-]+$/i.test(u) ? u : '';
  }

  function clickSfx(){
    try { if(typeof soundClick === 'function') soundClick(); } catch(e){}
  }

  function openEmail(customSubject){
    clickSfx();
    var href = buildMailtoUrl(customSubject);
    try {
      var a = document.createElement('a');
      a.href = href;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch(e){
      try { window.location.href = href; } catch(_){}
    }
    return href;
  }

  function openTelegram(){
    clickSfx();
    var url = safeTelegramUrl();
    if(!url) return '';
    try {
      var w = window.open(url, '_blank', 'noopener,noreferrer');
      /* على أندرويد (WebView) قد يُرجع window.open قيمة null رغم فتح التطبيق الخارجي، لذا لا نكرر الفتح */
      if(!w && !window.MALAZ_NATIVE){
        var a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    } catch(e){
      try { window.location.href = url; } catch(_){}
    }
    return url;
  }

  function hydrateContactUI(){
    var mailto = buildMailtoUrl();
    var tg = safeTelegramUrl();
    document.querySelectorAll('[data-contact-email]').forEach(function(el){
      el.textContent = CONTACT.email;
    });
    document.querySelectorAll('[data-contact-telegram-handle]').forEach(function(el){
      el.textContent = CONTACT.telegramHandle;
    });
    document.querySelectorAll('[data-contact-mailto]').forEach(function(el){
      el.setAttribute('href', mailto);
    });
    document.querySelectorAll('[data-contact-telegram-href]').forEach(function(el){
      if(tg) el.setAttribute('href', tg);
    });
  }

  window.MalazContact = {
    config: CONTACT,
    buildMailtoUrl: buildMailtoUrl,
    safeTelegramUrl: safeTelegramUrl,
    openEmail: openEmail,
    openTelegram: openTelegram,
    hydrate: hydrateContactUI
  };

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hydrateContactUI);
  else hydrateContactUI();
})();
