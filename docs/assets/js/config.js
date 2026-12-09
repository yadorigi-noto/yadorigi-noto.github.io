/* =========================================================
   やどり木サイトの設定（ここだけ書き換えれば動きが変わります）
   ========================================================= */
window.YADORIGI = {
  // Google Apps Script を「ウェブアプリ」として公開したときのURL（…/exec）。
  // 空のあいだは、予約カレンダーは「準備中」表示、お知らせは下の FALLBACK_NEWS を表示します。
  API_URL: "https://script.google.com/macros/s/AKfycbyvJ8dPelkYjYJ61gIdMQd9B3Iu3PLreR5zMHo7Ph5YMxcl460JYoxC704n12nWVNfyMQ/exec",

  // Googleアナリティクスの測定ID（「G-」で始まる文字）。空のあいだは計測しません。
  GA_ID: "G-YDFNP1ZZ8R",

  // noteを公開したら true に。「宿について」の最後に最新記事が1本出ます。
  NOTE_ENABLED: false,

  // 料金（表示用。実際の請求額はGoogle Apps Script側で計算し直します）
  PRICE: { base: 15000, baseGuests: 2, extraPerGuest: 7500, maxGuests: 4 },

  // 予約を受け付ける範囲
  MIN_LEAD_DAYS: 1,      // 何日後から予約できるか（1 = 明日から）
  MONTHS_AHEAD: 12,      // 何か月先まで表示するか
  MAX_NIGHTS: 14,        // 最長の連泊数

  // スプレッドシートにつながる前・つながらないときに出すお知らせ
  FALLBACK_NEWS: [
    { date: "2027-01-15", title: "ホームページを公開しました" },
    { date: "2027-01-15", title: "冬にお越しの方へ（スタッドレスタイヤが必須です）", body: "12月から3月ごろは、宿のまわりに雪が積もります。お車の方はスタッドレスタイヤでお越しください。" }
  ]
};
