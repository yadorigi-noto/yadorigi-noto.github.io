/* =========================================================
   予約ページ：空室カレンダー → 人数 → お客さま情報 → Squareのお支払いへ
   空き状況は Apps Script が「予約」シート＋OTA（Airbnb・Booking.com）の
   カレンダー（iCal）から計算して返します。
   ========================================================= */
(function () {
  var form = document.querySelector('[data-reserve-form]');
  if (!form) return;
  var cfg = window.YADORIGI || {}, api = window.yadorigiApi;
  var P = cfg.PRICE || { base: 15000, baseGuests: 2, extraPerGuest: 7500, maxGuests: 4 };
  var EN = /^en/.test(document.documentElement.lang || '');   // 英語ページ（/en/）では英語で表示
  function t(ja, en) { return EN ? en : ja; }
  var WEEK = EN ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['日', '月', '火', '水', '木', '金', '土'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var $ = function (s) { return form.querySelector(s) || document.querySelector(s); };
  var calEl = $('[data-cal]'), titleEl = $('[data-cal-title]'), statusEl = $('[data-cal-status]');
  var prevBtn = $('[data-cal-prev]'), nextBtn = $('[data-cal-next]');
  var msg = $('[data-form-msg]');

  var today = new Date(); today.setHours(0, 0, 0, 0);
  var minDate = addDays(today, cfg.MIN_LEAD_DAYS == null ? 1 : cfg.MIN_LEAD_DAYS);
  var maxDate = new Date(today.getFullYear(), today.getMonth() + (cfg.MONTHS_AHEAD || 12), 0);
  var maxNights = cfg.MAX_NIGHTS || 14;

  var state = {
    month: new Date(minDate.getFullYear(), minDate.getMonth(), 1),
    booked: {},          // 'YYYY-MM-DD' → true（その日の夜が埋まっている）
    loaded: false, loadError: false,
    checkin: null, checkout: null, guests: 2, sending: false
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function key(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function nights(a, b) { return Math.round((b - a) / 86400000); }
  function jp(d) { return EN ? WEEK[d.getDay()] + ', ' + d.getDate() + ' ' + MON[d.getMonth()] : (d.getMonth() + 1) + '月' + d.getDate() + '日（' + WEEK[d.getDay()] + '）'; }
  function yen(n) { return EN ? '¥' + n.toLocaleString('en-US') : n.toLocaleString('ja-JP') + '円'; }
  function guestsTxt(g) { return EN ? g + (g === 1 ? ' guest' : ' guests') : g + '名'; }
  function nightsTxt(n) { return EN ? n + (n === 1 ? ' night' : ' nights') : n + '泊'; }
  function perNight(g, d) {
    var base = P.base, extra = P.extraPerGuest;
    if (d) {
      var k = key(d), dow = d.getDay();
      (P.special || []).forEach(function (r) {
        if (k >= r.from && k <= r.to && r.days.indexOf(dow) >= 0 && (r.except || []).indexOf(k) < 0) {
          base = r.base;
          if (r.extraPerGuest != null) extra = r.extraPerGuest;
        }
      });
    }
    return base + Math.max(0, g - P.baseGuests) * extra;
  }
  function stayTotal(g, a, b) { var t = 0; for (var d = new Date(a); d < b; d = addDays(d, 1)) t += perNight(g, d); return t; }
  function rangeFree(a, b) { for (var d = new Date(a); d < b; d = addDays(d, 1)) if (state.booked[key(d)]) return false; return true; }

  /* ---------- 空き状況の読み込み ---------- */
  function load() {
    if (!api || !api.enabled()) {
      state.loaded = true;
      statusEl.textContent = t('ただいまオンライン予約の準備中です。ご予約はお問い合わせからご連絡ください。', 'Online booking is not available just now. Please contact us to book.');
      render(); return;
    }
    statusEl.textContent = t('空き状況を確認しています…', 'Checking availability…');
    api.get({ action: 'availability', from: key(minDate), to: key(maxDate) }).then(function (res) {
      if (!res || !res.ok) throw new Error('bad');
      state.booked = {}; (res.booked || []).forEach(function (d) { state.booked[d] = true; });
      state.loaded = true; statusEl.textContent = '';
      // 選んでいた日が埋まっていたら選び直し
      if (state.checkin && state.checkout && !rangeFree(state.checkin, state.checkout)) { state.checkin = state.checkout = null; statusEl.textContent = t('選んでいた日が埋まりました。別の日をお選びください。', 'Those dates have just been booked. Please choose other dates.'); }
      render();
    }).catch(function () {
      state.loadError = true; state.loaded = true;
      statusEl.textContent = t('空き状況を読み込めませんでした。ページを再読み込みしてください。', 'Could not load availability. Please reload the page.');
      render();
    });
  }

  /* ---------- カレンダー ---------- */
  function render() {
    var y = state.month.getFullYear(), m = state.month.getMonth();
    titleEl.textContent = EN ? MON[m] + ' ' + y : y + '年 ' + (m + 1) + '月';
    prevBtn.disabled = new Date(y, m, 1) <= new Date(minDate.getFullYear(), minDate.getMonth(), 1);
    nextBtn.disabled = new Date(y, m + 1, 1) > maxDate;
    var html = WEEK.map(function (w, i) { return '<span class="wd' + (i === 0 ? ' sun' : '') + '" role="columnheader">' + w + '</span>'; }).join('');
    var first = new Date(y, m, 1).getDay(), last = new Date(y, m + 1, 0).getDate();
    // 今月の、もう過ぎた週（予約できない日だけの週）は出さない。スマホで空いている日がすぐ目に入るように
    var skip = 0;
    while (skip + 7 - first <= last && new Date(y, m, skip + 7 - first) < minDate) skip += 7;
    var startDay = skip ? skip - first + 1 : 1;
    if (!skip) for (var i = 0; i < first; i++) html += '<span class="day empty" aria-hidden="true"></span>';
    var ready = state.loaded && !state.loadError && api && api.enabled();
    for (var d = startDay; d <= last; d++) {
      var dt = new Date(y, m, d), k = key(dt), cls = 'day', mark = '', label = jp(dt), clickable = false;
      var past = dt < minDate || dt > maxDate;
      var full = !!state.booked[k];
      var pn = perNight(state.guests, dt), deal = pn < perNight(state.guests), price = pn.toLocaleString('en-US');
      var isIn = state.checkin && +dt === +state.checkin, isOut = state.checkout && +dt === +state.checkout;
      var between = state.checkin && state.checkout && dt > state.checkin && dt < state.checkout;
      // チェックインを選んだあとは、満室の日でも「チェックアウト日」としてなら選べる
      var canBeOut = state.checkin && !state.checkout && dt > state.checkin && nights(state.checkin, dt) <= maxNights && rangeFree(state.checkin, dt);
      if (past) { cls += ' past'; }
      else if (isIn) { cls += ' in'; mark = 'IN'; clickable = true; label += t(' チェックイン', ' check-in'); }
      else if (isOut) { cls += ' out'; mark = 'OUT'; clickable = true; label += t(' チェックアウト', ' check-out'); }
      else if (between) { cls += ' between' + (deal ? ' deal' : ''); mark = price; clickable = true; label += ' ' + yen(pn); }
      else if (full && !canBeOut) { cls += ' full'; mark = '×'; label += t(' 満室', ' booked'); }
      else if (full) { mark = ''; clickable = ready; label += t(' チェックアウトのみ可', ' check-out only'); }
      else { mark = ready ? price : ''; clickable = ready; if (ready && deal) cls += ' deal'; label += t(' 空室 ', ' available, ') + yen(pn); }
      html += '<button type="button" class="' + cls + '" data-date="' + k + '"' + (clickable ? '' : ' disabled') +
        ' aria-label="' + label + '"' + (isIn || isOut ? ' aria-pressed="true"' : '') + '>' + d + '<small>' + mark + '</small></button>';
    }
    calEl.innerHTML = html;
    summary();
  }

  calEl.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-date]'); if (!b || b.disabled) return;
    var p = b.getAttribute('data-date').split('-'), dt = new Date(+p[0], +p[1] - 1, +p[2]);
    hideMsg();
    var restart = !state.checkin || state.checkout || dt <= state.checkin ||
      (!rangeFree(state.checkin, dt) && !state.booked[key(dt)]); // 間に満室がある空き日 → そこからチェックインし直し
    if (restart) {
      if (state.booked[key(dt)]) return;           // 満室の日はチェックインにできない
      state.checkin = dt; state.checkout = null;
      statusEl.textContent = t(jp(dt) + 'にチェックイン。次にチェックアウトの日を押してください。', 'Check-in ' + jp(dt) + '. Now tap your check-out date.');
    } else {
      if (!rangeFree(state.checkin, dt)) { statusEl.textContent = t('あいだに満室の日があります。別の日をお選びください。', 'Some nights in between are booked. Please choose other dates.'); return; }
      if (nights(state.checkin, dt) > maxNights) { statusEl.textContent = t(maxNights + '泊までご予約いただけます。', 'You can book up to ' + maxNights + ' nights.'); return; }
      state.checkout = dt;
      statusEl.textContent = t(nights(state.checkin, dt) + '泊を選びました。', nightsTxt(nights(state.checkin, dt)) + ' selected.');
    }
    render();
  });
  prevBtn.addEventListener('click', function () { state.month = new Date(state.month.getFullYear(), state.month.getMonth() - 1, 1); render(); });
  nextBtn.addEventListener('click', function () { state.month = new Date(state.month.getFullYear(), state.month.getMonth() + 1, 1); render(); });

  /* ---------- 人数と合計 ---------- */
  var minus = $('[data-guests-minus]'), plus = $('[data-guests-plus]'), out = $('[data-guests-out]');
  minus.addEventListener('click', function () { state.guests = Math.max(1, state.guests - 1); render(); });
  plus.addEventListener('click', function () { state.guests = Math.min(P.maxGuests, state.guests + 1); render(); });

  /* いちばん安い1泊料金（これから先の期間限定料金も含む）。ページ上部の「〜円〜」と下のバーに使う */
  function fromPrice(g) {
    var low = perNight(g), from = key(minDate);
    (P.special || []).forEach(function (r) {
      if (r.to < from) return;
      var extra = r.extraPerGuest != null ? r.extraPerGuest : P.extraPerGuest;
      low = Math.min(low, r.base + Math.max(0, g - P.baseGuests) * extra);
    });
    return low;
  }
  var fromEl = document.querySelector('[data-from-price]');
  if (fromEl) fromEl.textContent = EN ? 'from ' + yen(fromPrice(P.baseGuests)) : yen(fromPrice(P.baseGuests)) + '〜';

  var priceNote = document.querySelector('[data-cal-price-note]');
  function summary() {
    var g = state.guests, n = state.checkin && state.checkout ? nights(state.checkin, state.checkout) : 0;
    // カレンダーの数字が何名分の料金かを、人数に合わせて書き換える
    if (priceNote) priceNote.textContent = g <= P.baseGuests ? t('数字は1泊の料金（円・2名まで）', 'Figures: nightly rate in yen, up to 2 guests') : t('数字は1泊・' + g + '名の料金（円）', 'Figures: nightly rate in yen for ' + g + ' guests');
    out.textContent = EN ? g : g + '名'; minus.disabled = g <= 1; plus.disabled = g >= P.maxGuests;
    $('[data-sum-in]').textContent = state.checkin ? jp(state.checkin) : t('未選択', 'Not selected');
    $('[data-sum-out]').textContent = state.checkout ? jp(state.checkout) + '　' + nightsTxt(n) : t('未選択', 'Not selected');
    $('[data-sum-guests]').textContent = guestsTxt(g);
    var total = n ? stayTotal(g, state.checkin, state.checkout) : 0;
    $('[data-sum-total]').textContent = n ? yen(total) : '—';
    $('[data-bar-label]').textContent = EN ? nightsTxt(n || 1) + ' · ' + guestsTxt(g) : (n || 1) + '泊・' + g + '名';
    $('[data-bar-total]').textContent = n ? yen(total) : (EN ? 'from ' + yen(fromPrice(g)) : yen(fromPrice(g)) + '〜');
  }

  /* ---------- 送信 → Squareへ ---------- */
  function showMsg(t) { msg.textContent = t; msg.hidden = false; msg.classList.add('error'); msg.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  function hideMsg() { msg.hidden = true; }
  function setSending(on) {
    state.sending = on;
    form.querySelectorAll('button[type=submit]').forEach(function (b) { b.disabled = on; b.textContent = on ? t('お支払いページを準備しています…', 'Preparing your payment page…') : t('お支払いへ進む', 'Continue to payment'); });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (state.sending) return;
    if (!api || !api.enabled()) return showMsg(t('ただいまオンライン予約の準備中です。お問い合わせからご連絡ください。', 'Online booking is not available just now. Please contact us.'));
    if (!state.checkin || !state.checkout) return showMsg(t('カレンダーでチェックインとチェックアウトの日をお選びください。', 'Please choose your check-in and check-out dates on the calendar.'));
    var f = form;
    var need = [['name', t('お名前', 'your name')], ['email', t('メールアドレス', 'your email')], ['phone', t('電話番号', 'your phone number')], ['address', t('ご住所', 'your home address')]];
    if (f.arrival && !f.arrival.value) need.push(['arrival', t('到着予定時刻', 'your estimated arrival time')]);
    for (var i = 0; i < need.length; i++) if (!f[need[i][0]].value.trim()) { f[need[i][0]].focus(); return showMsg(EN ? 'Please ' + (need[i][0] === 'arrival' ? 'choose ' : 'enter ') + need[i][1] + '.' : need[i][1] + (need[i][0] === 'arrival' ? 'をお選びください。' : 'をご入力ください。')); }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) { f.email.focus(); return showMsg(t('メールアドレスの形をご確認ください。', 'Please check your email address.')); }
    if (!/^[0-9０-９\-－+() ]{10,}$/.test(f.phone.value.trim())) { f.phone.focus(); return showMsg(t('電話番号をご確認ください。', 'Please check your phone number.')); }
    if (!f.agree.checked) return showMsg(t('キャンセルポリシーとハウスルールへの同意にチェックを入れてください。', 'Please tick the box to agree to the cancellation policy and house rules.'));
    setSending(true); hideMsg();
    api.post({
      action: 'reserve', checkin: key(state.checkin), checkout: key(state.checkout), guests: state.guests,
      name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(),
      address: f.address.value.trim(), note: [f.arrival && f.arrival.value ? '到着予定：' + f.arrival.value : '', f.note.value.trim()].filter(Boolean).join('\n'), website: f.website.value,
      lang: EN ? 'en' : 'ja'
    }).then(function (res) {
      if (res && res.ok && res.url) {
        /* アクセス解析：決済画面へ進んだ（予約の途中まで） */
        var went = false, go = function () { if (went) return; went = true; window.location.href = res.url; };
        if (typeof window.gtag === 'function') {
          window.gtag('event', 'begin_checkout', { currency: 'JPY', nights: Math.round((state.checkout - state.checkin) / 864e5), guests: state.guests, event_callback: go, event_timeout: 1500 });
          setTimeout(go, 1600);
        } else go();
        return;
      }
      setSending(false);
      showMsg((res && res.error) || t('ご予約を受け付けられませんでした。時間をおいてもう一度お試しください。', 'We could not take your booking. Please try again in a little while.'));
      if (res && res.code === 'UNAVAILABLE') { state.checkin = state.checkout = null; load(); }
    }).catch(function () {
      setSending(false);
      showMsg(t('通信できませんでした。電波の良いところで、もう一度お試しください。', 'Could not connect. Please check your connection and try again.'));
    });
  });

  // Squareの画面から「戻る」で帰ってきたときにボタンを元に戻す
  window.addEventListener('pageshow', function () { setSending(false); });

  render(); load();
})();
