/* 共通の動き：スマホのメニュー、API呼び出しの道具 */
(function () {
  var drawer = document.getElementById('drawer');
  var openBtns = document.querySelectorAll('[data-menu-open]');
  var lastFocus = null;
  function open() {
    lastFocus = document.activeElement;
    drawer.hidden = false;
    document.body.classList.add('menu-open');
    openBtns.forEach(function (b) { b.setAttribute('aria-expanded', 'true'); });
    var c = drawer.querySelector('[data-menu-close]'); if (c) c.focus();
  }
  function close() {
    drawer.hidden = true;
    document.body.classList.remove('menu-open');
    openBtns.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
    if (lastFocus) lastFocus.focus();
  }
  if (drawer) {
    openBtns.forEach(function (b) { b.addEventListener('click', open); });
    drawer.querySelectorAll('[data-menu-close]').forEach(function (b) { b.addEventListener('click', close); });
    drawer.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    drawer.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', close); });
  }

  var cfg = window.YADORIGI || {};
  window.yadorigiApi = {
    enabled: function () { return !!cfg.API_URL; },
    get: function (params) {
      var q = Object.keys(params).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
      return fetch(cfg.API_URL + '?' + q, { method: 'GET' }).then(function (r) { return r.json(); });
    },
    // text/plain で送ると、ブラウザの事前確認（CORS）なしでApps Scriptに届きます
    post: function (body) {
      return fetch(cfg.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json(); });
    }
  };
  window.yadorigiEsc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  };
})();

/* アクセス解析（config.js の GA_ID が入っているときだけ読み込む） */
(function () {
  var id = (window.YADORIGI || {}).GA_ID;
  if (!id) return;
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id);
  // 予約完了ページに来たら「予約完了」として記録
  if (/thanks\.html$/.test(location.pathname)) window.gtag('event', 'reservation_complete');
})();
