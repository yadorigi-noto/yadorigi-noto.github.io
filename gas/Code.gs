/**
 * 古民家やどり木  予約・お知らせ・お問い合わせの裏方（Google Apps Script）
 * ------------------------------------------------------------------
 * このスクリプトは Googleスプレッドシート「やどり木HP 管理表」に紐づけて使います。
 * はじめに一度だけ setup() を実行してください（シートと自動チェックが作られます）。
 *
 * 秘密の情報は「プロジェクトの設定 > スクリプト プロパティ」に入れます（コードには書きません）:
 *   SQUARE_ACCESS_TOKEN  … Squareのアクセストークン
 *   SQUARE_LOCATION_ID   … Squareの店舗（ロケーション）ID
 *   SQUARE_ENV           … sandbox（お試し）または production（本番）
 *   OWNER_EMAIL          … 予約・問い合わせの通知先（家主のGmail）
 *   SITE_URL             … 公開しているサイトのURL（例 https://yadorigi-noto.com）
 *   ICAL_URLS            … Airbnb・Booking.com のカレンダー書き出しURL（1行に1つ）
 *   NOTE_RSS             … https://note.com/kominka_yadorigi/rss
 *   ADD_TO_CALENDAR      … true にすると、確定した予約を家主のGoogleカレンダーに入れます
 */

var TZ = 'Asia/Tokyo';
var PRICE = { base: 15000, baseGuests: 2, extraPerGuest: 7500, maxGuests: 4 };
// 期間限定の料金（その日の「夜」で判定）。days: 0=日〜6=土。except: 祝日の前の夜など、通常料金にする日。extraPerGuest: その期間の3名目からの1名料金
// 変えるときは docs/assets/js/config.js の PRICE.special も同じにする
var PRICE_SPECIAL = [
  { from: '2027-01-04', to: '2027-02-28', days: [1, 2, 3, 4], except: ['2027-02-10', '2027-02-22'], base: 12000 },
  // SSTR2027（日程は仮。発表されたら直す）：Booking.com・Airbnbの24,000円（2名）・1人7,500円より1割安く
  { from: '2027-05-22', to: '2027-05-30', days: [0, 1, 2, 3, 4, 5, 6], base: 21600, extraPerGuest: 6750 },
  // SSTRの平日（5/23〜27泊）：3サイトとも1人10,000円（perPerson: 1名ごとの料金。1名から人数分）
  { from: '2027-05-23', to: '2027-05-27', days: [0, 1, 2, 3, 4, 5, 6], perPerson: 10000 },
  // ハイシーズン（GW・夏・10月末の特別SSTR）：SSTRと同じ。Booking.com・Airbnbの24,000円（2名）より1割安く
  { from: '2027-04-29', to: '2027-05-04', days: [0, 1, 2, 3, 4, 5, 6], base: 21600, extraPerGuest: 6750 },
  { from: '2027-07-31', to: '2027-08-15', days: [0, 1, 2, 3, 4, 5, 6], base: 21600, extraPerGuest: 6750 },
  { from: '2027-10-29', to: '2027-10-30', days: [0, 1, 2, 3, 4, 5, 6], base: 21600, extraPerGuest: 6750 }
];
var INSTAGRAM_URL = 'https://www.instagram.com/kominka_yadorigi/';
var HOLD_MINUTES = 30;      // お支払い待ちの間、日にちを押さえておく時間
var LINK_CLOSE_MINUTES = 24; // この時間がたったら支払い画面を閉じる（押さえが切れる前に。確認は5分ごと）
var MEMO_LINK_CLOSED = '支払い画面を閉じました';
var MEMO_EN = '英語ページから'; // 英語ページ（/en/）からの予約の目印。確定メールを英語で送ります
var MAX_NIGHTS = 14;
var MIN_LEAD_DAYS = 1;
var MONTHS_AHEAD = 12;
var SQUARE_VERSION = '2026-11-18';

var SHEET_RESERVE = '予約';
var SHEET_NEWS = 'お知らせ';
var SHEET_CLOSED = '休業日';
var SHEET_CONTACT = '問い合わせ';

var RESERVE_HEADERS = ['受付日時', '予約番号', '状態', 'チェックイン', 'チェックアウト', '泊数', '人数', '金額', 'お名前', 'メール', '電話', '住所', 'ご要望', 'Square注文ID', 'Square決済リンクID', '決済URL', 'メモ'];
var COL = {}; RESERVE_HEADERS.forEach(function (h, i) { COL[h] = i; });
var STATUS = { HOLD: '支払い待ち', CONFIRMED: '確定', CANCELLED: 'キャンセル', EXPIRED: '期限切れ', LATE: '要対応（期限後の支払い）' };

/* =================================================================
   はじめに一度だけ実行
   ================================================================= */
function setup() {
  var ss = SpreadsheetApp.getActive();
  fillDefaultProps_();
  ensureSheet_(ss, SHEET_RESERVE, RESERVE_HEADERS, [4, 5]);
  var news = ensureSheet_(ss, SHEET_NEWS, ['日付', 'タイトル', '本文（任意）', 'リンク（任意）', '表示する'], [1]);
  if (news.getLastRow() === 1) {
    news.appendRow(['2026-12-09', 'ホームページを公開しました', '', '', true]);
    news.getRange('E2:E').insertCheckboxes();
  }
  ensureSheet_(ss, SHEET_CLOSED, ['日付', 'メモ（例：家主不在）'], [1]);
  ensureSheet_(ss, SHEET_CONTACT, ['受付日時', 'お名前', 'メール', '内容'], []);
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'checkPayments') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('checkPayments').timeBased().everyMinutes(5).create();
  Logger.log('準備ができました。初めての時だけ「デプロイ > 新しいデプロイ > ウェブアプリ」で公開。2回目からは「デプロイ > デプロイを管理 > 鉛筆 > 新しいバージョン」にしてください（URLが変わりません）。');
}

/* 決まっている設定は自動で入れる。鍵（SQUARE_ACCESS_TOKEN）だけは手で入れる */
function fillDefaultProps_() {
  var p = PropertiesService.getScriptProperties();
  var defaults = {
    OWNER_EMAIL: Session.getEffectiveUser().getEmail(),
    SITE_URL: 'https://yadorigi-noto.github.io',
    SQUARE_ENV: 'sandbox',
    NOTE_RSS: 'https://note.com/kominka_yadorigi/rss'
  };
  Object.keys(defaults).forEach(function (k) { if (!p.getProperty(k) && defaults[k]) p.setProperty(k, defaults[k]); });
  if (p.getProperty('SQUARE_ACCESS_TOKEN') && !p.getProperty('SQUARE_LOCATION_ID')) {
    var locs = (squareFetch_('get', '/v2/locations').locations || []).filter(function (l) { return l.status === 'ACTIVE'; });
    if (locs.length) {
      p.setProperty('SQUARE_LOCATION_ID', locs[0].id);
      Logger.log('SquareのロケーションIDを自動で入れました: ' + locs[0].name);
    }
  }
  if (!p.getProperty('SQUARE_ACCESS_TOKEN')) Logger.log('まだ SQUARE_ACCESS_TOKEN が入っていません。入れてから、もう一度 setup を実行してください。');
}

function ensureSheet_(ss, name, headers, textCols) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#E9E4D8');
  }
  textCols.forEach(function (c) { sh.getRange(2, c, sh.getMaxRows() - 1, 1).setNumberFormat('@'); });
  return sh;
}

/* =================================================================
   サイトからの呼び出し口
   ================================================================= */
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.action === 'availability') return json_({ ok: true, booked: bookedNights_(p.from, p.to) });
    if (p.action === 'news') return json_({ ok: true, items: news_() });
    if (p.action === 'note') return json_({ ok: true, item: latestNote_() });
    if (p.action === 'ical') return ContentService.createTextOutput(icalExport_()).setMimeType(ContentService.MimeType.ICAL);
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'サーバーでエラーが起きました。' });
  }
}

function doPost(e) {
  var d = {};
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: '送信内容を読み取れませんでした。' }); }
  if (d.website) return json_({ ok: true }); // 迷惑投稿よけ（人には見えない欄に入力があれば無視）
  try {
    if (d.action === 'reserve') return json_(reserve_(d));
    if (d.action === 'contact') return json_(contact_(d));
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    console.error(err);
    notifyOwner_('【やどり木HP】エラーが起きました', String(err && err.stack || err));
    return json_({ ok: false, error: d.lang === 'en' ? 'Something went wrong. Please contact us.' : 'エラーが起きました。お手数ですがお問い合わせからご連絡ください。' });
  }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k) || ''; }

/* =================================================================
   空き状況
   ================================================================= */
function bookedNights_(from, to) {
  var set = {};
  // 1) このサイトで受けた予約（確定＋支払い待ちで期限内）
  reserveRows_().forEach(function (r) {
    if (isBlocking_(r.row)) eachNight_(r.row[COL['チェックイン']], r.row[COL['チェックアウト']], function (k) { set[k] = true; });
  });
  // 2) 休業日シート
  var closed = sheet_(SHEET_CLOSED);
  if (closed.getLastRow() > 1) closed.getRange(2, 1, closed.getLastRow() - 1, 1).getValues().forEach(function (v) {
    var k = ymd_(v[0]); if (k) set[k] = true;
  });
  // 3) Airbnb・Booking.com のカレンダー
  otaNights_().forEach(function (k) { set[k] = true; });
  return Object.keys(set).filter(function (k) { return (!from || k >= from) && (!to || k <= to); }).sort();
}

function isBlocking_(row) {
  var st = row[COL['状態']];
  if (st === STATUS.CONFIRMED) return true;
  if (st === STATUS.HOLD) {
    var t = row[COL['受付日時']] instanceof Date ? row[COL['受付日時']] : new Date(row[COL['受付日時']]);
    return (Date.now() - t.getTime()) < HOLD_MINUTES * 60000;
  }
  return false;
}

function otaNights_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('ota');
  if (hit) return JSON.parse(hit);
  var urls = prop_('ICAL_URLS').split(/\s+/).filter(String);
  var out = [];
  urls.forEach(function (u) {
    try {
      var res = UrlFetchApp.fetch(u, { muteHttpExceptions: true, followRedirects: true });
      if (res.getResponseCode() !== 200) { console.warn('iCal取得失敗 ' + res.getResponseCode() + ' ' + u); return; }
      out = out.concat(parseIcal_(res.getContentText()));
    } catch (err) { console.warn('iCal取得失敗 ' + err); }
  });
  cache.put('ota', JSON.stringify(out), 600); // 10分ごとに取り直す
  return out;
}

function parseIcal_(text) {
  var lines = text.replace(/\r\n[ \t]/g, '').split(/\r?\n/);
  var nights = [], start = null, end = null;
  lines.forEach(function (l) {
    if (l.indexOf('BEGIN:VEVENT') === 0) { start = end = null; }
    else if (l.indexOf('DTSTART') === 0) start = l.split(':').pop().slice(0, 8);
    else if (l.indexOf('DTEND') === 0) end = l.split(':').pop().slice(0, 8);
    else if (l.indexOf('END:VEVENT') === 0 && start) {
      var s = start.slice(0, 4) + '-' + start.slice(4, 6) + '-' + start.slice(6, 8);
      var e = end ? end.slice(0, 4) + '-' + end.slice(4, 6) + '-' + end.slice(6, 8) : null;
      eachNight_(s, e || s, function (k) { nights.push(k); });
      if (!e || e === s) nights.push(s);
    }
  });
  return nights;
}

function eachNight_(inDate, outDate, fn) {
  var a = toDate_(inDate), b = toDate_(outDate);
  if (!a || !b) return;
  for (var d = new Date(a); d < b; d.setDate(d.getDate() + 1)) fn(ymd_(d));
}

/* =================================================================
   予約 → Squareのお支払いページを作る
   ================================================================= */
function reserve_(d) {
  var en = d.lang === 'en';
  function E(ja, eng) { return en ? eng : ja; }
  var ci = toDate_(d.checkin), co = toDate_(d.checkout), g = parseInt(d.guests, 10);
  var today = toDate_(ymd_(new Date()));
  var min = addDays_(today, MIN_LEAD_DAYS);
  var max = new Date(today.getFullYear(), today.getMonth() + MONTHS_AHEAD, 0);
  if (!ci || !co || co <= ci) return { ok: false, error: E('日にちをお選びください。', 'Please choose your dates.') };
  var n = Math.round((co - ci) / 86400000);
  if (ci < min || co > addDays_(max, 1)) return { ok: false, error: E('この日にちはオンラインで受け付けていません。', 'These dates cannot be booked online.') };
  if (n > MAX_NIGHTS) return { ok: false, error: E(MAX_NIGHTS + '泊までご予約いただけます。', 'You can book up to ' + MAX_NIGHTS + ' nights.') };
  if (!(g >= 1 && g <= PRICE.maxGuests)) return { ok: false, error: E('人数は1〜' + PRICE.maxGuests + '名です。', 'Bookings are for 1 to ' + PRICE.maxGuests + ' guests.') };
  ['name', 'email', 'phone', 'address'].forEach(function (k) { d[k] = String(d[k] || '').trim().slice(0, 200); });
  d.note = String(d.note || '').trim().slice(0, 1000);
  if (!d.name || !d.phone || !d.address || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return { ok: false, error: E('お客さま情報をご確認ください。', 'Please check your details.') };

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    CacheService.getScriptCache().remove('ota'); // 最新のOTA予約で確かめ直す
    var booked = {}; bookedNights_().forEach(function (k) { booked[k] = true; });
    var clash = false; eachNight_(ci, co, function (k) { if (booked[k]) clash = true; });
    if (clash) return { ok: false, code: 'UNAVAILABLE', error: E('申し訳ありません。選ばれた日はちょうど埋まってしまいました。別の日をお選びください。', 'Sorry, those dates have just been booked. Please choose other dates.') };

    var amount = 0; eachNight_(ci, co, function (k) { amount += nightPrice_(k, g); });
    var id = 'Y' + Utilities.formatDate(new Date(), TZ, 'yyMMdd') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    var link = squareCreateLink_(id, ymd_(ci), ymd_(co), n, g, amount, d);
    var row = [new Date(), id, STATUS.HOLD, ymd_(ci), ymd_(co), n, g, amount, d.name, d.email, d.phone, d.address, d.note,
      link.order_id, link.id, link.url, en ? MEMO_EN : ''];
    sheet_(SHEET_RESERVE).appendRow(row);
    return { ok: true, url: link.url, id: id };
  } finally {
    lock.releaseLock();
  }
}

function squareBase_() { return prop_('SQUARE_ENV') === 'production' ? 'https://connect.squareup.com' : 'https://connect.squareupsandbox.com'; }

function squareFetch_(method, path, body) {
  var res = UrlFetchApp.fetch(squareBase_() + path, {
    method: method, contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'Square-Version': SQUARE_VERSION, Authorization: 'Bearer ' + prop_('SQUARE_ACCESS_TOKEN') },
    payload: body ? JSON.stringify(body) : undefined
  });
  var code = res.getResponseCode(), data = {};
  try { data = JSON.parse(res.getContentText() || '{}'); } catch (e) {}
  if (code >= 300) throw new Error('Square ' + method + ' ' + path + ' → ' + code + ' ' + res.getContentText());
  return data;
}

function squareCreateLink_(id, ci, co, n, g, amount, d) {
  var site = prop_('SITE_URL').replace(/\/$/, '');
  var en = d.lang === 'en';
  var body = {
    idempotency_key: id,
    quick_pay: {
      name: en ? 'Kominka Yadorigi stay ' + ci.replace(/-/g, '/') + ' – ' + co.replace(/-/g, '/') + ' (' + n + (n === 1 ? ' night, ' : ' nights, ') + g + (g === 1 ? ' guest)' : ' guests)')
        : '古民家やどり木 ご宿泊 ' + ci.replace(/-/g, '/') + '〜' + co.replace(/-/g, '/') + '（' + n + '泊・' + g + '名）',
      price_money: { amount: amount, currency: 'JPY' },
      location_id: prop_('SQUARE_LOCATION_ID')
    },
    checkout_options: { redirect_url: site + (en ? '/en/thanks.html' : '/thanks.html'), ask_for_shipping_address: false },
    pre_populated_data: { buyer_email: d.email },
    payment_note: '予約番号 ' + id
  };
  var data;
  try {
    data = squareFetch_('post', '/v2/online-checkout/payment-links', body);
  } catch (err) {
    // Squareがメールアドレスを受け付けない時は、入力欄を空にして作り直す（お客様は支払い画面で入力できる）
    if (String(err).indexOf('INVALID_EMAIL_ADDRESS') < 0) throw err;
    delete body.pre_populated_data;
    body.idempotency_key = id + '-r';
    data = squareFetch_('post', '/v2/online-checkout/payment-links', body);
  }
  return data.payment_link;
}

/* =================================================================
   5分ごと：お支払いが済んだか確認 → 確定メール
   ================================================================= */
function checkPayments() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return; // 前の確認がまだ動いている時は、次の回にまわす
  try {
    var sh = sheet_(SHEET_RESERVE);
    reserveRows_().forEach(function (r) {
      var row = r.row, st = row[COL['状態']];
      if (!row[COL['Square注文ID']]) return;
      var age = (Date.now() - toTime_(row[COL['受付日時']])) / 60000;
      // 確認するのは「支払い待ち」と、期限切れから24時間以内のもの（期限後に払われていないか）
      if (st !== STATUS.HOLD && !(st === STATUS.EXPIRED && age < HOLD_MINUTES + 24 * 60)) return;
      var paid = false;
      try {
        var o = squareFetch_('get', '/v2/orders/' + encodeURIComponent(row[COL['Square注文ID']])).order || {};
        paid = o.state === 'COMPLETED' || (o.tenders && o.tenders.length > 0);
      } catch (err) { console.warn(err); return; }

      if (paid && st === STATUS.HOLD) {
        confirm_(sh, r);
      } else if (paid) {
        lateRow_(sh, r);
      } else if (st === STATUS.HOLD) {
        // 押さえが切れる前に支払い画面を閉じる（切れた後に払われて、同じ日に2組入るのを防ぐ）
        if (age >= LINK_CLOSE_MINUTES && String(row[COL['メモ']]).indexOf(MEMO_LINK_CLOSED) < 0) {
          try {
            squareFetch_('delete', '/v2/online-checkout/payment-links/' + encodeURIComponent(row[COL['Square決済リンクID']]));
          } catch (err) { console.warn(err); }
          sh.getRange(r.index, COL['メモ'] + 1).setValue(appendMemo_(row[COL['メモ']], MEMO_LINK_CLOSED));
        }
        if (age >= HOLD_MINUTES) sh.getRange(r.index, COL['状態'] + 1).setValue(STATUS.EXPIRED);
      }
    });
  } finally {
    lock.releaseLock();
  }
}

function confirm_(sh, r) {
  var row = r.row;
  sh.getRange(r.index, COL['状態'] + 1).setValue(STATUS.CONFIRMED);
  row[COL['状態']] = STATUS.CONFIRMED;
  sendConfirmation_(row);
  if (prop_('ADD_TO_CALENDAR') === 'true') addToCalendar_(row);
}

// 期限が切れた後にお支払いがあった時：日にちが空いていれば確定、ふさがっていれば家主に連絡
function lateRow_(sh, r) {
  var row = r.row;
  CacheService.getScriptCache().remove('ota');
  var booked = {}; bookedNights_().forEach(function (k) { booked[k] = true; });
  var clash = false; eachNight_(toDate_(row[COL['チェックイン']]), toDate_(row[COL['チェックアウト']]), function (k) { if (booked[k]) clash = true; });
  if (!clash) {
    confirm_(sh, r);
    sh.getRange(r.index, COL['メモ'] + 1).setValue(appendMemo_(row[COL['メモ']], '期限後のお支払い→空いていたので確定'));
    return;
  }
  sh.getRange(r.index, COL['状態'] + 1).setValue(STATUS.LATE);
  notifyOwner_('【要対応】期限後にお支払いがありました（' + row[COL['予約番号']] + '）',
    ['予約の押さえが切れた後にお支払いがありましたが、その日はすでにほかの予約で埋まっています。',
     'お客様に連絡のうえ、Squareの管理画面から返金してください。',
     '',
     '予約番号：' + row[COL['予約番号']],
     '日にち：' + ymd_(row[COL['チェックイン']]) + ' 〜 ' + ymd_(row[COL['チェックアウト']]),
     'お名前：' + row[COL['お名前']],
     'メール：' + row[COL['メール']],
     '電話：' + row[COL['電話']],
     '金額：' + Number(row[COL['金額']]).toLocaleString('ja-JP') + '円'].join('\n'));
}

function toTime_(v) { var t = v instanceof Date ? v : new Date(v); return t.getTime(); }
function appendMemo_(memo, text) { return memo ? memo + ' / ' + text : text; }

function sendConfirmation_(row) {
  var ci = toDate_(row[COL['チェックイン']]), co = toDate_(row[COL['チェックアウト']]);
  if (String(row[COL['メモ']]).indexOf(MEMO_EN) >= 0) return sendConfirmationEn_(row, ci, co);
  var body = [
    row[COL['お名前']] + ' さま',
    '',
    '古民家やどり木です。ご予約とお支払いを確認しました。',
    '当日お会いできるのを楽しみにしています。',
    '',
    '■ ご予約内容',
    '予約番号：' + row[COL['予約番号']],
    'チェックイン：' + jpDate_(ci) + ' 15:00から',
    'チェックアウト：' + jpDate_(co) + ' 10:00まで（' + row[COL['泊数']] + '泊）',
    '人数：' + row[COL['人数']] + '名',
    'お支払い済み：' + Number(row[COL['金額']]).toLocaleString('ja-JP') + '円（税込）',
    '',
    '■ 場所',
    '〒925-0601 石川県羽咋市菅池町ヤ2（駐車場3台・無料）',
    'のと里山海道「千里浜IC」から約20分／能越自動車道「氷見IC」から約20分',
    '冬は雪が積もります。お車の方は冬用タイヤでお越しください。',
    '宿の近くにはお店がないため、途中での買い出しがおすすめです。',
    '⚠ 宿の手前の車庫の前で左へ折り返す曲がり角は見通しが悪く、ご近所の方が急に出てこられることもあります。ゆっくりお進みください。',
    '道順の写真：' + prop_('SITE_URL').replace(/\/$/, '') + '/access.html',
    '',
    '■ キャンセルについて',
    '4日前まで無料、3日前30%、2日前50%、前日80%、当日・連絡なし100%です。',
    'キャンセルやご変更は、このメールにご返信ください。',
    '',
    '宿の日々の様子や季節の景色は、Instagramで発信しています。',
    'よろしければ、お越しの前にのぞいてみてください。',
    INSTAGRAM_URL,
    '',
    '古民家やどり木　家主 mai',
    prop_('SITE_URL')
  ].join('\n');
  MailApp.sendEmail({ to: row[COL['メール']], subject: '【古民家やどり木】ご予約が確定しました（' + jpDate_(ci) + '）', body: body, name: '古民家やどり木', replyTo: prop_('OWNER_EMAIL') });
  notifyOwner_('【やどり木】新しい予約 ' + jpDate_(ci) + '〜 ' + row[COL['人数']] + '名 ' + row[COL['お名前']] + 'さま',
    'HPから予約が入り、お支払いも済みました。\n\n' + body +
    '\n\n電話：' + row[COL['電話']] + '\n住所：' + row[COL['住所']] + '\nご要望：' + (row[COL['ご要望']] || 'なし') +
    '\n\n★ Airbnb・Booking.com のカレンダーで、この日を「予約不可」にしてください。');
}

// 英語ページ（/en/）からの予約の確定メール
function sendConfirmationEn_(row, ci, co) {
  var site = prop_('SITE_URL').replace(/\/$/, '');
  var n = Number(row[COL['泊数']]), g = Number(row[COL['人数']]);
  var body = [
    'Dear ' + row[COL['お名前']] + ',',
    '',
    'Thank you for booking Kominka Yadorigi. We have received your booking and payment.',
    'We look forward to welcoming you.',
    '',
    '- Your booking',
    'Booking number: ' + row[COL['予約番号']],
    'Check-in: ' + enDate_(ci) + ', from 3 pm',
    'Check-out: ' + enDate_(co) + ', by 10 am (' + n + (n === 1 ? ' night)' : ' nights)'),
    'Guests: ' + g,
    'Paid: JPY ' + Number(row[COL['金額']]).toLocaleString('en-US') + ' (tax included)',
    '',
    '- Address',
    'Ya-2 Sugaike-machi, Hakui, Ishikawa 925-0601, Japan (free parking for 3 cars)',
    '〒925-0601 石川県羽咋市菅池町ヤ2',
    'About 1 hour by car from Kanazawa, and about 20 minutes from Chirihama IC (Noto Satoyama Kaido) or Himi IC (Noetsu Expressway).',
    'By train: JR Nanao Line to Hakui Station, then about 20 minutes by taxi. We can book a taxi for you if you reply to this email.',
    'Your host does not speak English, but you can write to us in English. A translation app helps at the house.',
    'Snow settles here in winter. If you drive, please use winter tyres.',
    'There are no shops near the house, so please buy food on your way.',
    'Google Maps: https://maps.app.goo.gl/W4eNiapgGDKyGk4V9',
    '',
    '- Cancellation',
    'Free up to 4 days before. 3 days before: 30%. 2 days before: 50%. The day before: 80%. Same day or no-show: 100%.',
    'To cancel or change your booking, just reply to this email.',
    '',
    'You can see daily life at the house and the seasons on Instagram:',
    INSTAGRAM_URL,
    '',
    'Mai, your host at Kominka Yadorigi',
    site + '/en/'
  ].join('\n');
  MailApp.sendEmail({ to: row[COL['メール']], subject: 'Your stay at Kominka Yadorigi is confirmed (' + enDate_(ci) + ')', body: body, name: 'Kominka Yadorigi', replyTo: prop_('OWNER_EMAIL') });
  notifyOwner_('【やどり木】新しい予約（英語ページから） ' + jpDate_(ci) + '〜 ' + g + '名 ' + row[COL['お名前']] + 'さま',
    'HPの英語ページから予約が入り、お支払いも済みました。お客さまには下の英語の確定メールを送りました。\n\n' + body +
    '\n\n電話：' + row[COL['電話']] + '\n住所：' + row[COL['住所']] + '\nご要望：' + (row[COL['ご要望']] || 'なし') +
    '\n\n★ Airbnb・Booking.com のカレンダーで、この日を「予約不可」にしてください。');
}

function addToCalendar_(row) {
  try {
    CalendarApp.getDefaultCalendar().createAllDayEvent('やどり木 ' + row[COL['お名前']] + 'さま ' + row[COL['人数']] + '名（HP予約）',
      toDate_(row[COL['チェックイン']]), toDate_(row[COL['チェックアウト']]), { description: '予約番号 ' + row[COL['予約番号']] + '\n電話 ' + row[COL['電話']] });
  } catch (err) { console.warn(err); }
}

/* =================================================================
   お知らせ・note・お問い合わせ・iCal書き出し
   ================================================================= */
function news_() {
  var sh = sheet_(SHEET_NEWS);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues()
    .filter(function (r) { return r[1] && r[4] !== false; })
    .map(function (r) { return { date: ymd_(r[0]) || String(r[0]), title: String(r[1]), body: String(r[2] || ''), link: String(r[3] || '') }; })
    .sort(function (a, b) { return b.date.localeCompare(a.date); })
    .slice(0, 30);
}

function latestNote_() {
  var cache = CacheService.getScriptCache(), hit = cache.get('note');
  if (hit) return JSON.parse(hit);
  var url = prop_('NOTE_RSS'); if (!url) return null;
  var xml = XmlService.parse(UrlFetchApp.fetch(url).getContentText());
  var item = xml.getRootElement().getChild('channel').getChild('item');
  if (!item) return null;
  var media = XmlService.getNamespace('media', 'http://search.yahoo.com/mrss/');
  var th = item.getChild('thumbnail', media);
  var out = {
    title: item.getChildText('title'), link: item.getChildText('link'),
    date: ymd_(new Date(item.getChildText('pubDate'))),
    thumb: th ? (th.getAttribute('url') ? th.getAttribute('url').getValue() : th.getText()) : ''
  };
  cache.put('note', JSON.stringify(out), 3600);
  return out;
}

function contact_(d) {
  var en = d.lang === 'en';
  var name = String(d.name || '').trim().slice(0, 100), email = String(d.email || '').trim().slice(0, 200), msg = String(d.message || '').trim().slice(0, 4000);
  if (!name || !msg || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: en ? 'Please check what you entered.' : '入力内容をご確認ください。' };
  var cache = CacheService.getScriptCache();
  if (cache.get('c:' + email)) return { ok: false, error: en ? 'Please wait a moment before sending again.' : '少し時間をおいてから、もう一度お送りください。' };
  cache.put('c:' + email, '1', 60);
  sheet_(SHEET_CONTACT).appendRow([new Date(), name, email, msg]);
  MailApp.sendEmail({ to: prop_('OWNER_EMAIL'), subject: '【やどり木HP】お問い合わせ' + (en ? '（英語ページから）' : '') + '：' + name + 'さま', body: msg + '\n\n―――\n' + name + '\n' + email + '\n（このメールに返信すると、お客さまに届きます）', replyTo: email, name: 'やどり木HP' });
  if (en) {
    MailApp.sendEmail({ to: email, subject: 'We received your message (Kominka Yadorigi)', name: 'Kominka Yadorigi', replyTo: prop_('OWNER_EMAIL'),
      body: 'Dear ' + name + ',\n\nThank you for your message. We will usually reply within 2 days.\n\n-- Your message --\n' + msg + '\n\nKominka Yadorigi\n' + prop_('SITE_URL').replace(/\/$/, '') + '/en/\nInstagram: ' + INSTAGRAM_URL });
    return { ok: true };
  }
  MailApp.sendEmail({ to: email, subject: '【古民家やどり木】お問い合わせを受け付けました', name: '古民家やどり木', replyTo: prop_('OWNER_EMAIL'),
    body: name + ' さま\n\nお問い合わせありがとうございます。古民家やどり木です。\n原則、当日から2日以内にご返信します。\n\n―― お問い合わせ内容 ――\n' + msg + '\n\n古民家やどり木\n' + prop_('SITE_URL') + '\nInstagram：' + INSTAGRAM_URL });
  return { ok: true };
}

/* Airbnb・Booking.com に「HPで入った予約」を読み込ませるためのカレンダー */
function icalExport_() {
  var out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//yadorigi//reserve//JA', 'CALSCALE:GREGORIAN'];
  reserveRows_().forEach(function (r) {
    if (!isBlocking_(r.row)) return;
    out.push('BEGIN:VEVENT', 'UID:' + r.row[COL['予約番号']] + '@yadorigi',
      'DTSTAMP:' + Utilities.formatDate(new Date(), 'UTC', "yyyyMMdd'T'HHmmss'Z'"),
      'DTSTART;VALUE=DATE:' + String(ymd_(r.row[COL['チェックイン']])).replace(/-/g, ''),
      'DTEND;VALUE=DATE:' + String(ymd_(r.row[COL['チェックアウト']])).replace(/-/g, ''),
      'SUMMARY:Reserved (yadorigi website)', 'END:VEVENT');
  });
  out.push('END:VCALENDAR');
  return out.join('\r\n');
}

/* =================================================================
   小さな道具
   ================================================================= */
function sheet_(name) { return SpreadsheetApp.getActive().getSheetByName(name); }
function reserveRows_() {
  var sh = sheet_(SHEET_RESERVE);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, RESERVE_HEADERS.length).getValues()
    .map(function (row, i) { return { index: i + 2, row: row }; });
}
function ymd_(v) {
  if (!v) return '';
  if (v instanceof Date) return isNaN(v) ? '' : Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  var m = String(v).match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
  return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : '';
}
function toDate_(v) { var k = ymd_(v); if (!k) return null; var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function nightPrice_(k, g) { // k = 'YYYY-MM-DD'（その日の夜）
  var base = PRICE.base, extra = PRICE.extraPerGuest, pp = null, dow = toDate_(k).getDay();
  PRICE_SPECIAL.forEach(function (r) {
    if (k >= r.from && k <= r.to && r.days.indexOf(dow) >= 0 && (r.except || []).indexOf(k) < 0) {
      if (r.perPerson != null) { pp = r.perPerson; return; }
      pp = null; base = r.base;
      if (r.extraPerGuest != null) extra = r.extraPerGuest;
    }
  });
  if (pp != null) return pp * g;
  return base + Math.max(0, g - PRICE.baseGuests) * extra;
}
function addDays_(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
function enDate_(d) { return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ', ' + d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getFullYear(); }
function jpDate_(d) { return (d.getMonth() + 1) + '月' + d.getDate() + '日（' + '日月火水木金土'.charAt(d.getDay()) + '）'; }
function notifyOwner_(subject, body) { var to = prop_('OWNER_EMAIL'); if (to) MailApp.sendEmail({ to: to, subject: subject, body: body, name: 'やどり木HP' }); }

/* 動作確認用：スクリプトエディタから実行するとログに空き状況が出ます */
function testAvailability() { Logger.log(bookedNights_()); }
