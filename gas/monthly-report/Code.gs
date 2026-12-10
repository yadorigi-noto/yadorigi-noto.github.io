/**
 * やどり木 月次レポート用データ（Googleアナリティクス＋Search Console）
 * 毎月1日の朝に「先月」と「先々月」の数字をこのスプレッドシートに書き出します。
 * Claude（マーケター）がこの表と「やどり木HP 管理表」を読んで月次レポートを作ります。
 * 作成: Claude（claude.ai プロジェクト「HP制作」）
 */
var GA_PROPERTY = 'properties/541910228';          // GA4 プロパティ「古民家やどり木」
var SC_SITE = 'https://yadorigi-noto.com/';        // Search Console のプロパティ
var SHEET_ID = '1_aYSJxRVnvIzHjPtcm_oF3zunQmeA9n-6d75LjGcqMM'; // 書き出し先「やどり木 月次レポート用データ（GA・サーチコンソール）」
var EVENTS = ['reservation_complete', 'begin_checkout', 'generate_lead', 'click', 'scroll'];

/** はじめに1回だけ実行：毎月の自動実行を登録して、今月分を試しに書き出します */
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('monthly').timeBased().onMonthDay(1).atHour(6).inTimezone('Asia/Tokyo').create();
  thisMonthSoFar();
}

/** 毎月1日に自動実行：先月分を書き出し */
function monthly() {
  var now = new Date();
  var first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  var last = new Date(now.getFullYear(), now.getMonth(), 0);
  writeMonth_(first, last);
}

/** 試し・途中確認用：今月1日〜昨日 */
function thisMonthSoFar() {
  var now = new Date();
  var first = new Date(now.getFullYear(), now.getMonth(), 1);
  var y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (y < first) y = first;
  writeMonth_(first, y);
}

function writeMonth_(start, end) {
  var tz = 'Asia/Tokyo', f = function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); };
  var name = Utilities.formatDate(start, tz, 'yyyy-MM');
  var ps = new Date(start.getFullYear(), start.getMonth() - 1, 1), pe = new Date(start.getFullYear(), start.getMonth(), 0);
  var cur = { startDate: f(start), endDate: f(end) }, prev = { startDate: f(ps), endDate: f(pe) };
  var rows = [['やどり木 月次データ', name, '期間', cur.startDate + '〜' + cur.endDate, '前月', prev.startDate + '〜' + prev.endDate], ['作成', Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm')]];
  var add = function (title, table) { rows.push([]); rows.push(['■ ' + title]); table.forEach(function (r) { rows.push(r); }); };

  // ---- Googleアナリティクス ----
  try {
    add('GA 全体（今月 / 前月）', ga_([cur, prev], ['dateRange'], ['activeUsers', 'newUsers', 'sessions', 'screenPageViews', 'engagementRate', 'averageSessionDuration', 'keyEvents'], 10));
    add('GA イベント数（今月）', gaFilter_(cur, ['eventName'], ['eventCount'], EVENTS));
    add('GA 予約の流れ×参照元（どこから来た人が予約・問い合わせまで進んだか）', gaFilter_(cur, ['eventName', 'sessionSourceMedium', 'sessionCampaignName'], ['eventCount'], ['reservation_complete', 'begin_checkout', 'generate_lead']));
    add('GA 集客チャネル', ga_([cur], ['sessionDefaultChannelGroup'], ['sessions', 'engagedSessions', 'keyEvents'], 20));
    add('GA 参照元/メディア/キャンペーン（UTM）', ga_([cur], ['sessionSourceMedium', 'sessionCampaignName'], ['sessions', 'engagedSessions', 'keyEvents'], 20));
    add('GA 国別', ga_([cur], ['country'], ['activeUsers', 'sessions', 'engagedSessions', 'keyEvents'], 20));
    add('GA 言語', ga_([cur], ['language'], ['activeUsers'], 10));
    add('GA デバイス', ga_([cur], ['deviceCategory'], ['activeUsers', 'sessions'], 5));
    add('GA ページ別', ga_([cur], ['pagePath'], ['screenPageViews', 'activeUsers', 'userEngagementDuration'], 25));
    add('GA ランディングページ', ga_([cur], ['landingPage'], ['sessions', 'engagedSessions', 'keyEvents'], 15));
  } catch (e) { add('GA エラー', [[String(e)]]); }

  // ---- Search Console（データは2〜3日遅れ）----
  try {
    add('Search Console 合計（今月 / 前月）', [['期間', 'クリック', '表示回数', 'CTR', '平均掲載順位']].concat([cur, prev].map(function (p) {
      var r = sc_(p, [], 1)[0] || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
      return [p.startDate + '〜' + p.endDate, r.clicks, r.impressions, r.ctr, r.position];
    })));
    add('Search Console 検索キーワード', scTable_(cur, 'query', 30));
    add('Search Console ページ', scTable_(cur, 'page', 15));
    add('Search Console 国', scTable_(cur, 'country', 15));
  } catch (e) { add('Search Console エラー', [[String(e)]]); }

  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sh = ss.getSheetByName(name) || ss.insertSheet(name, 0);
  sh.clear();
  var w = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 1);
  rows = rows.map(function (r) { r = r.slice(); while (r.length < w) r.push(''); return r; });
  sh.getRange(1, 1, rows.length, w).setValues(rows);
}

function ga_(ranges, dims, mets, limit) {
  var res = AnalyticsData.Properties.runReport({
    dateRanges: ranges, dimensions: dims.filter(function (d) { return d !== 'dateRange'; }).map(function (d) { return { name: d }; }),
    metrics: mets.map(function (m) { return { name: m }; }), limit: limit,
    orderBys: [{ metric: { metricName: mets[0] }, desc: true }]
  }, GA_PROPERTY);
  return gaRows_(res, dims, mets, ranges.length > 1);
}
function gaFilter_(range, dims, mets, values) {
  var res = AnalyticsData.Properties.runReport({
    dateRanges: [range], dimensions: dims.map(function (d) { return { name: d }; }), metrics: mets.map(function (m) { return { name: m }; }),
    dimensionFilter: { filter: { fieldName: 'eventName', inListFilter: { values: values } } }, limit: 100
  }, GA_PROPERTY);
  return gaRows_(res, dims, mets, false);
}
function gaRows_(res, dims, mets, multi) {
  var head = dims.filter(function (d) { return d !== 'dateRange'; }).concat(multi ? ['期間'] : []).concat(mets);
  var out = [head];
  (res.rows || []).forEach(function (r) {
    out.push((r.dimensionValues || []).map(function (v) { return v.value; }).concat((r.metricValues || []).map(function (v) { return Number(v.value); })));
  });
  if (out.length === 1) out.push(['（データなし）']);
  return out;
}

function sc_(range, dims, limit) {
  var url = 'https://www.googleapis.com/webmasters/v3/sites/' + encodeURIComponent(SC_SITE) + '/searchAnalytics/query';
  var r = UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: JSON.stringify({ startDate: range.startDate, endDate: range.endDate, dimensions: dims, rowLimit: limit })
  });
  if (r.getResponseCode() !== 200) throw new Error('Search Console ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText()).rows || [];
}
function scTable_(range, dim, limit) {
  var out = [[dim, 'クリック', '表示回数', 'CTR', '平均掲載順位']];
  sc_(range, [dim], limit).forEach(function (r) { out.push([r.keys[0], r.clicks, r.impressions, r.ctr, r.position]); });
  if (out.length === 1) out.push(['（データなし）']);
  return out;
}
