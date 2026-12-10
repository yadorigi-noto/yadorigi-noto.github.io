/* お問い合わせフォーム：Apps Script経由で家主のGmailに届けます */
(function () {
  var form = document.querySelector('[data-contact-form]');
  if (!form) return;
  var msg = form.querySelector('[data-form-msg]'), btn = form.querySelector('button[type=submit]');
  var api = window.yadorigiApi;
  function show(text, isErr) { msg.textContent = text; msg.hidden = false; msg.classList.toggle('error', !!isErr); }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = { action: 'contact', name: form.name.value.trim(), email: form.email.value.trim(), message: form.message.value.trim(), website: form.website.value };
    if (!d.name || !d.email || !d.message) return show('お名前・メールアドレス・お問い合わせ内容をご入力ください。', true);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return show('メールアドレスの形をご確認ください。', true);
    if (!api || !api.enabled()) return show('ただいまフォームの準備中です。お手数ですが、下のメールアドレスへ直接お送りください。', true);
    btn.disabled = true; btn.textContent = '送信しています…';
    api.post(d).then(function (res) {
      if (res && res.ok) { if (typeof window.gtag === 'function') window.gtag('event', 'generate_lead', { method: 'contact_form' }); form.reset(); show('お問い合わせを受け付けました。確認のメールをお送りしています。原則、当日から2日以内にご返信します。'); }
      else show((res && res.error) || '送信できませんでした。時間をおいてもう一度お試しください。', true);
    }).catch(function () { show('送信できませんでした。通信状況をご確認のうえ、もう一度お試しください。', true); })
      .then(function () { btn.disabled = false; btn.textContent = '送信する'; });
  });
})();
