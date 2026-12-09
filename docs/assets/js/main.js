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

/* アクセス解析（タグは各ページの<head>に入っています。ここでは予約完了だけ記録） */
(function () {
  if (typeof window.gtag !== 'function') return;
  if (/thanks\.html$/.test(location.pathname)) window.gtag('event', 'reservation_complete');
})();
