/* 家主のノート：noteの最新記事を1本表示（NOTE_ENABLED が true のときだけ） */
(function () {
  var sec = document.querySelector('[data-note-section]');
  var cfg = window.YADORIGI || {}, api = window.yadorigiApi;
  if (!sec || !cfg.NOTE_ENABLED || !api || !api.enabled()) return;
  api.get({ action: 'note' }).then(function (res) {
    var it = res && res.item; if (!it) return;
    sec.querySelector('[data-note-title]').textContent = it.title;
    sec.querySelector('[data-note-date]').textContent = String(it.date || '').slice(0, 10).replace(/-/g, '.');
    sec.querySelector('[data-note-link]').href = it.link;
    if (it.thumb) { var t = sec.querySelector('[data-note-thumb]'); t.src = it.thumb; t.hidden = false; }
    sec.hidden = false;
  }).catch(function () {});
})();
