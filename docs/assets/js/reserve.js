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
  var WEEK = ['日', '月', '火', '水', '木', '金', '土'];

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
  function jp(d) { return (d.getMonth() + 1) + '月' + d.getDate() + '日（' + WEEK[d.getDay()] + '）'; }
  function yen(n) { return n.toLocaleString('ja-JP') + '円'; }
  function perNight(g, d) {
    var base = P.base;
    if (d) {
      var k = key(d), dow = d.getDay();
      (P.special || []).forEach(function (r) {
        if (k >= r.from && k <= r.to && r.days.indexOf(dow) >= 0 && (r.except || []).indexOf(k) < 0) base = r.base;
      });
    }
    return base + Math.max(0, g - P.baseGuests) * P.extraPerGuest;
  }
  function stayTotal(g, a, b) { var t = 0; for (var d = new Date(a); d < b; d = addDays(d, 1)) t += perNight(g, d); return t; }
  function rangeFree(a, b) { for (var d = new Date(a); d < b; d = addDays(d, 1)) if (state.booked[key(d)]) return false; return true; }

  /* ---------- 空き状況の読み込み ---------- */
  function load() {
    if (!api || !api.enabled()) {
      state.loaded = true;
      statusEl.textContent = 'ただいまオンライン予約の準備中です。ご予約はお問い合わせからご連絡ください。';
      render(); return;
    }
    statusEl.textContent = '空き状況を確認しています…';
    api.get({ action: 'availability', from: key(minDate), to: key(maxDate) }).then(function (res) {
      if (!res || !res.ok) throw new Error('bad');
      state.booked = {}; (res.booked || []).forEach(function (d) { state.booked[d] = true; });
      state.loaded = true; statusEl.textContent = '';
      // 選んでいた日が埋まっていたら選び直し
      if (state.checkin && state.checkout && !rangeFree(state.checkin, state.checkout)) { state.checkin = state.checkout = null; statusEl.textContent = '選んでいた日が埋まりました。別の日をお選びください。'; }
      render();
    }).catch(function () {
      state.loadError = true; state.loaded = true;
      statusEl.textContent = '空き状況を読み込めませんでした。ページを再読み込みしてください。';
      render();
    });
  }

  /* ---------- カレンダー ---------- */
  function render() {
    var y = state.month.getFullYear(), m = state.month.getMonth();
    titleEl.textContent = y + '年 ' + (m + 1) + '月';
    prevBtn.disabled = new Date(y, m, 1) <= new Date(minDate.getFullYear(), minDate.getMonth(), 1);
    nextBtn.disabled = new Date(y, m + 1, 1) > maxDate;
    var html = WEEK.map(function (w, i) { return '<span class="wd' + (i === 0 ? ' sun' : '') + '" role="columnheader">' + w + '</span>'; }).join('');
    var first = new Date(y, m, 1).getDay(), last = new Date(y, m + 1, 0).getDate();
    for (var i = 0; i < first; i++) html += '<span class="day empty" aria-hidden="true"></span>';
    var ready = state.loaded && !state.loadError && api && api.enabled();
    for (var d = 1; d <= last; d++) {
      var dt = new Date(y, m, d), k = key(dt), cls = 'day', mark = '', label = jp(dt), clickable = false;
      var past = dt < minDate || dt > maxDate;
      var full = !!state.booked[k];
      var isIn = state.checkin && +dt === +state.checkin, isOut = state.checkout && +dt === +state.checkout;
      var between = state.checkin && state.checkout && dt > state.checkin && dt < state.checkout;
      // チェックインを選んだあとは、満室の日でも「チェックアウト日」としてなら選べる
      var canBeOut = state.checkin && !state.checkout && dt > state.checkin && nights(state.checkin, dt) <= maxNights && rangeFree(state.checkin, dt);
      if (past) { cls += ' past'; }
      else if (isIn) { cls += ' in'; mark = 'IN'; clickable = true; label += ' チェックイン'; }
      else if (isOut) { cls += ' out'; mark = 'OUT'; clickable = true; label += ' チェックアウト'; }
      else if (between) { cls += ' between'; mark = ''; clickable = true; }
      else if (full && !canBeOut) { cls += ' full'; mark = '×'; label += ' 満室'; }
      else { mark = ready ? '○' : ''; clickable = ready; label += full ? ' チェックアウトのみ可' : ' 空室'; }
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
      statusEl.textContent = jp(dt) + 'にチェックイン。次にチェックアウトの日を押してください。';
    } else {
      if (!rangeFree(state.checkin, dt)) { statusEl.textContent = 'あいだに満室の日があります。別の日をお選びください。'; return; }
      if (nights(state.checkin, dt) > maxNights) { statusEl.textContent = maxNights + '泊までご予約いただけます。'; return; }
      state.checkout = dt;
      statusEl.textContent = nights(state.checkin, dt) + '泊を選びました。';
    }
    render();
  });
  prevBtn.addEventListener('click', function () { state.month = new Date(state.month.getFullYear(), state.month.getMonth() - 1, 1); render(); });
  nextBtn.addEventListener('click', function () { state.month = new Date(state.month.getFullYear(), state.month.getMonth() + 1, 1); render(); });

  /* ---------- 人数と合計 ---------- */
  var minus = $('[data-guests-minus]'), plus = $('[data-guests-plus]'), out = $('[data-guests-out]');
  minus.addEventListener('click', function () { state.guests = Math.max(1, state.guests - 1); summary(); });
  plus.addEventListener('click', function () { state.guests = Math.min(P.maxGuests, state.guests + 1); summary(); });

  function summary() {
    var g = state.guests, n = state.checkin && state.checkout ? nights(state.checkin, state.checkout) : 0;
    out.textContent = g + '名'; minus.disabled = g <= 1; plus.disabled = g >= P.maxGuests;
    $('[data-sum-in]').textContent = state.checkin ? jp(state.checkin) : '未選択';
    $('[data-sum-out]').textContent = state.checkout ? jp(state.checkout) + '　' + n + '泊' : '未選択';
    $('[data-sum-guests]').textContent = g + '名';
    var total = n ? stayTotal(g, state.checkin, state.checkout) : 0;
    $('[data-sum-total]').textContent = n ? yen(total) : '—';
    $('[data-bar-label]').textContent = (n || 1) + '泊・' + g + '名';
    $('[data-bar-total]').textContent = n ? yen(total) : yen(perNight(g)) + '〜';
  }

  /* ---------- 送信 → Squareへ ---------- */
  function showMsg(t) { msg.textContent = t; msg.hidden = false; msg.classList.add('error'); msg.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  function hideMsg() { msg.hidden = true; }
  function setSending(on) {
    state.sending = on;
    form.querySelectorAll('button[type=submit]').forEach(function (b) { b.disabled = on; b.textContent = on ? 'お支払いページを準備しています…' : 'お支払いへ進む'; });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (state.sending) return;
    if (!api || !api.enabled()) return showMsg('ただいまオンライン予約の準備中です。お問い合わせからご連絡ください。');
    if (!state.checkin || !state.checkout) return showMsg('カレンダーでチェックインとチェックアウトの日をお選びください。');
    var f = form;
    var need = [['name', 'お名前'], ['email', 'メールアドレス'], ['phone', '電話番号'], ['address', 'ご住所']];
    if (f.arrival && !f.arrival.value) need.push(['arrival', '到着予定時刻']);
    for (var i = 0; i < need.length; i++) if (!f[need[i][0]].value.trim()) { f[need[i][0]].focus(); return showMsg(need[i][1] + (need[i][0] === 'arrival' ? 'をお選びください。' : 'をご入力ください。')); }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) { f.email.focus(); return showMsg('メールアドレスの形をご確認ください。'); }
    if (!/^[0-9０-９\-－+() ]{10,}$/.test(f.phone.value.trim())) { f.phone.focus(); return showMsg('電話番号をご確認ください。'); }
    if (!f.agree.checked) return showMsg('キャンセルポリシーとハウスルールへの同意にチェックを入れてください。');
    setSending(true); hideMsg();
    api.post({
      action: 'reserve', checkin: key(state.checkin), checkout: key(state.checkout), guests: state.guests,
      name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(),
      address: f.address.value.trim(), note: [f.arrival && f.arrival.value ? '到着予定：' + f.arrival.value : '', f.note.value.trim()].filter(Boolean).join('\n'), website: f.website.value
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
      showMsg((res && res.error) || 'ご予約を受け付けられませんでした。時間をおいてもう一度お試しください。');
      if (res && res.code === 'UNAVAILABLE') { state.checkin = state.checkout = null; load(); }
    }).catch(function () {
      setSending(false);
      showMsg('通信できませんでした。電波の良いところで、もう一度お試しください。');
    });
  });

  // Squareの画面から「戻る」で帰ってきたときにボタンを元に戻す
  window.addEventListener('pageshow', function () { setSending(false); });

  render(); load();
})();
