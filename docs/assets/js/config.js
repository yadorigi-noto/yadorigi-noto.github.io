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
  // special: 期間限定の料金（その日の「夜」で判定。days: 0=日〜6=土、except: 通常料金にする夜、extraPerGuest: その期間の3名目からの1名料金、perPerson: 1名ごとの料金）
  // 変えるときは gas/Code.gs の PRICE_SPECIAL も同じにする
  PRICE: { base: 15000, baseGuests: 2, extraPerGuest: 7500, maxGuests: 4,
    special: [
      { from: "2027-01-04", to: "2027-02-28", days: [1, 2, 3, 4], except: ["2027-02-10", "2027-02-22"], base: 13000 },
      // SSTR2027（日程は仮。発表されたら直す）：Booking.com・Airbnbの24,000円（2名）・1人7,500円より1割安く
      { from: "2027-05-22", to: "2027-05-30", days: [0, 1, 2, 3, 4, 5, 6], base: 21600, extraPerGuest: 6750 },
      // SSTRの平日（5/23〜27泊）：3サイトとも1人10,000円（perPerson: 1名ごとの料金。1名から人数分）
      { from: "2027-05-23", to: "2027-05-27", days: [0, 1, 2, 3, 4, 5, 6], perPerson: 10000 },
      // ハイシーズン（GW・夏・10月末の特別SSTR）：SSTRと同じ。Booking.com・Airbnbの24,000円（2名）より1割安く
      { from: "2027-04-29", to: "2027-05-04", days: [0, 1, 2, 3, 4, 5, 6], base: 21600, extraPerGuest: 6750 },
      { from: "2027-07-31", to: "2027-08-15", days: [0, 1, 2, 3, 4, 5, 6], base: 21600, extraPerGuest: 6750 },
      { from: "2027-10-29", to: "2027-10-30", days: [0, 1, 2, 3, 4, 5, 6], base: 21600, extraPerGuest: 6750 }
    ] },

  // 予約を受け付ける範囲
  MIN_LEAD_DAYS: 1,      // 何日後から予約できるか（1 = 明日から）
  MONTHS_AHEAD: 12,      // 何か月先まで表示するか
  MAX_NIGHTS: 14,        // 最長の連泊数

  // スプレッドシートにつながる前・つながらないときに出すお知らせ
  FALLBACK_NEWS: [
    { date: "2026-12-09", title: "ホームページを公開しました" }
  ]
};
