/* お知らせ：スプレッドシート「お知らせ」シートの行を新しい順に表示 */
(function () {
  var lists = document.querySelectorAll('[data-news]');
  if (!lists.length) return;
  var cfg = window.YADORIGI || {}, api = window.yadorigiApi, esc = window.yadorigiEsc;
  function fmt(d) { return String(d || '').slice(0, 10).replace(/-/g, '.'); }
  function render(items) {
    items = (items || []).slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    lists.forEach(function (ul) {
      var full = ul.hasAttribute('data-full');
      var limit = parseInt(ul.getAttribute('data-limit') || '0', 10);
      var list = limit ? items.slice(0, limit) : items;
      if (!list.length) { ul.innerHTML = '<li><span class="news-title">現在お知らせはありません</span></li>'; return; }
      ul.innerHTML = list.map(function (it, i) {
        var id = 'news-' + fmt(it.date).replace(/\./g, '') + '-' + i;
        // トップ：本文があればお知らせ一覧へ、本文がなくリンクだけならリンク先（詳しいページ）へ
        var href = it.body ? 'news.html#' + id : it.link;
        var title = full || !href ? '<span class="news-title">' + esc(it.title) + '</span>'
          : '<a class="news-title" href="' + esc(href) + '">' + esc(it.title) + '</a>';
        var body = full && it.body ? '<p class="news-body">' + esc(it.body) + '</p>' : '';
        var link = full && it.link ? '<a href="' + esc(it.link) + '" style="font-size:14px">くわしく見る</a>' : '';
        return '<li id="' + id + '"><span class="news-date">' + fmt(it.date) + '</span><div style="display:flex;flex-direction:column;gap:6px">' + title + body + link + '</div></li>';
      }).join('');
    });
  }
  if (api && api.enabled()) {
    api.get({ action: 'news' }).then(function (res) { render(res && res.items && res.items.length ? res.items : cfg.FALLBACK_NEWS); })
      .catch(function () { render(cfg.FALLBACK_NEWS); });
  } else {
    render(cfg.FALLBACK_NEWS);
  }
})();
