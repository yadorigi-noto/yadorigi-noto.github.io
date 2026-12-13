/* お問い合わせフォーム：Apps Script経由で家主のGmailに届けます */
(function () {
  var form = document.querySelector('[data-contact-form]');
  if (!form) return;
  var msg = form.querySelector('[data-form-msg]'), btn = form.querySelector('button[type=submit]');
  var api = window.yadorigiApi;
  var EN = /^en/.test(document.documentElement.lang || '');   // 英語ページでは英語で表示
  function t(ja, en) { return EN ? en : ja; }
  function show(text, isErr) { msg.textContent = text; msg.hidden = false; msg.classList.toggle('error', !!isErr); }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = { action: 'contact', name: form.name.value.trim(), email: form.email.value.trim(), message: form.message.value.trim(), website: form.website.value, lang: EN ? 'en' : 'ja' };
    if (!d.name || !d.email || !d.message) return show(t('お名前・メールアドレス・お問い合わせ内容をご入力ください。', 'Please enter your name, email and message.'), true);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return show(t('メールアドレスの形をご確認ください。', 'Please check your email address.'), true);
    if (!api || !api.enabled()) return show(t('ただいまフォームの準備中です。お手数ですが、下のメールアドレスへ直接お送りください。', 'The form is not available just now. Please email us at the address below.'), true);
    btn.disabled = true; btn.textContent = t('送信しています…', 'Sending…');
    api.post(d).then(function (res) {
      if (res && res.ok) { if (typeof window.gtag === 'function') window.gtag('event', 'generate_lead', { method: 'contact_form' }); form.reset(); show(t('お問い合わせを受け付けました。確認のメールをお送りしています。原則、当日から2日以内にご返信します。', 'Thank you, your message has been sent. We have emailed you a copy and will usually reply within 2 days.')); }
      else show((res && res.error) || t('送信できませんでした。時間をおいてもう一度お試しください。', 'Could not send. Please try again in a little while.'), true);
    }).catch(function () { show(t('送信できませんでした。通信状況をご確認のうえ、もう一度お試しください。', 'Could not send. Please check your connection and try again.'), true); })
      .then(function () { btn.disabled = false; btn.textContent = t('送信する', 'Send'); });
  });
})();
