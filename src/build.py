#!/usr/bin/env python3
"""やどり木サイトの組み立て。

src/pages/*.html（各ページの中身）に、共通のヘッダー・メニュー・フッターを
はめこんで docs/ に書き出します。GitHub Pages は docs/ をそのまま公開します。

使い方:  python3 src/build.py
"""
import html
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src" / "pages"
OUT = ROOT / "docs"

SITE_NAME = "古民家やどり木"
# 公開時のURL（独自ドメインを取ったらここを書き換えて再実行）
SITE_URL = "https://yadorigi-noto.com"
# 公開日（承認③）までは検索エンジンに載せない。公開するときに False にして作り直す
PRELAUNCH = False

# 書体を変えるときは、ここと assets/css/style.css の --font-* を変えます
FONTS_URL = ("https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@400;500;700"
             "&family=Zen+Old+Mincho:wght@500;600;700&family=Open+Sans:wght@300;400&display=swap")

NAV = [
    ("about", "about.html", "宿について"),
    ("stay", "stay.html", "過ごし方"),
    ("access", "access.html", "アクセス"),
    ("faq", "faq.html", "よくある質問"),
    ("news", "news.html", "お知らせ"),
    ("contact", "contact.html", "お問い合わせ"),
]
FOOTER_NAV = [
    ("about.html", "宿について"), ("stay.html", "過ごし方"),
    ("reserve.html", "予約"), ("access.html", "アクセス"),
    ("faq.html", "よくある質問"), ("news.html", "お知らせ"),
    ("contact.html", "お問い合わせ"), ("https://www.instagram.com/kominka_yadorigi/", "Instagram"),
]
PRICE_SHORT = "1組 15,000円〜（2名まで同額）"

MENU_ICON = ('<svg width="26" height="14" viewBox="0 0 26 14" aria-hidden="true">'
             '<path d="M0 1h26M0 7h26M0 13h26" stroke-width="1.2"></path></svg>')
CLOSE_ICON = ('<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">'
              '<path d="M2 2l16 16M18 2L2 18" stroke="#F3F0E8" stroke-width="1.2"></path></svg>')


def parse(path):
    text = path.read_text(encoding="utf-8")
    m = re.match(r"\s*<!--(.*?)-->\s*", text, re.S)
    meta = {}
    if m:
        for line in m.group(1).strip().splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                meta[k.strip()] = v.strip()
        text = text[m.end():]
    return meta, text


def lang_switch(extra=""):
    """言語の切り替え「JP / EN」。今いる日本語（JP）を濃く、英語（EN）は薄いリンク"""
    cls = "lang-switch" + (" " + extra if extra else "")
    return (f'<span class="{cls}" role="group" aria-label="言語">'
            '<span class="lang-cur" lang="ja"><span aria-hidden="true">JP</span><span class="sr-only">日本語（表示中）</span></span>'
            '<span class="lang-sep" aria-hidden="true">/</span>'
            '<a href="en/" lang="en" hreflang="en" aria-label="English">EN</a></span>')


def header(active, on_photo):
    links = []
    for key, href, label in NAV:
        cur = ' aria-current="page"' if key == active else ""
        links.append(f'<a href="{href}"{cur}>{label}</a>')
    links.append(lang_switch())
    links.append('<a class="gnav-reserve" href="reserve.html">予約する</a>')
    cls = "site-header on-photo" if on_photo else "site-header"
    return f"""<header class="{cls}">
  <a class="brand" href="index.html"><span class="brand-ja">古民家やどり木</span><span class="brand-en">yadorigi</span></a>
  <nav class="gnav" aria-label="メイン">{''.join(links)}</nav>
  {lang_switch("sp")}
  <button class="menu-btn" type="button" aria-label="メニューを開く" aria-controls="drawer" aria-expanded="false" data-menu-open>{MENU_ICON}</button>
</header>"""


def drawer():
    links = "".join(f'<a href="{href}">{label}</a>' for _, href, label in NAV)
    return f"""<div class="drawer" id="drawer" hidden role="dialog" aria-modal="true" aria-label="メニュー">
  <div class="drawer-top">
    <a class="brand" href="index.html" style="color:#F3F0E8"><span class="brand-ja">古民家やどり木</span><span class="brand-en">yadorigi</span></a>
    <button class="menu-btn" type="button" aria-label="メニューを閉じる" data-menu-close>{CLOSE_ICON}</button>
  </div>
  <div class="drawer-body">
    <a class="btn-reserve" href="reserve.html">空室を見て予約する</a>
    <p class="small">一日一組限定・{PRICE_SHORT}</p>
  </div>
  <nav aria-label="メイン（スマホ）">{links}<a href="https://www.instagram.com/kominka_yadorigi/" target="_blank" rel="noopener">Instagram</a>{lang_switch("drawer-lang")}</nav>
  <div class="drawer-logo"><img src="assets/img/logo-white.png" alt="" width="300" height="1029" loading="lazy"></div>
</div>"""


def cta_band():
    return f"""<section class="cta-band" aria-label="ご予約">
  <div class="cta-band-inner">
    <p>一日一組限定。{PRICE_SHORT}</p>
    <a class="btn-reserve" href="reserve.html">空室を見て予約する</a>
  </div>
</section>"""


def footer():
    links = "".join(f'<a href="{h}">{l}</a>' for h, l in FOOTER_NAV)
    return f"""<footer class="site-footer">
  <div class="footer-inner">
    <img class="footer-logo" src="assets/img/logo-white.png" alt="古民家やどり木" width="300" height="1029" loading="lazy">
    <nav class="fnav" aria-label="フッター">{links}</nav>
    <div class="footer-info">
      <p>〒925-0601 石川県羽咋市菅池町ヤ2</p>
      <p><a href="privacy.html">プライバシーポリシー</a></p>
      <p><a href="legal.html">特定商取引法に基づく表記</a></p>
      <p class="copy">© yadorigi</p>
    </div>
  </div>
</footer>"""


STICKY_RESERVE = """<div class="sticky-cta"><a class="btn-reserve" href="reserve.html">空室を見て予約する</a></div>"""


import hashlib as _h
ROOT_CSS = __import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)), "..", "docs", "assets", "css", "style.css")  # ASSET_V
def _ver(path):
    try:
        return _h.md5(open(path,'rb').read()).hexdigest()[:8]
    except OSError:
        return "1"

def _ga_id():
    import re, os
    cfg = os.path.join(os.path.dirname(ROOT_CSS), "..", "js", "config.js")
    m = re.search(r'GA_ID:\s*"([^"]*)"', open(cfg, encoding="utf-8").read())
    return m.group(1) if m else ""

def ga_tag():
    gid = _ga_id()
    if not gid:
        return ""
    return f"""<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id={gid}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){{dataLayer.push(arguments);}}
  gtag('js', new Date());
  /* 家主・制作側の閲覧を集計から外す：一度 ?staff=on を付けて開いたブラウザは「内部」扱い（?staff=off で解除） */
  try {{
    var q = location.search;
    if (/[?&]staff=on/.test(q)) localStorage.setItem('yadorigi_staff', '1');
    if (/[?&]staff=off/.test(q)) localStorage.removeItem('yadorigi_staff');
    var staff = localStorage.getItem('yadorigi_staff') === '1';
  }} catch (e) {{ var staff = false; }}
  gtag('config', '{gid}', staff ? {{ traffic_type: 'internal' }} : {{}});
</script>
"""


# ---------------------------------------------------------------
# 検索エンジン・AI検索向けの構造化データ（JSON-LD）
# ここの内容は、サイトに書いてある事実だけにしています。
# 料金・時間・設備を変えたら、ここも合わせて直してください。
# ---------------------------------------------------------------
import json as _json

BUSINESS = {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    "@id": f"{SITE_URL}/#lodging",
    "name": SITE_NAME,
    "alternateName": ["やどり木", "yadorigi"],
    "description": ("石川県羽咋市神子原の古民家ゲストハウス。大正時代の伝統的な民家「アズマダチ」を受け継いだ、"
                    "家主同居型の農村リトリート宿。一日一組限定・最大4名、和室2間（8畳・6畳）と囲炉裏のスペースなど約60㎡。素泊まりのみ。"),
    "url": f"{SITE_URL}/",
    "image": [f"{SITE_URL}/assets/img/{n}" for n in
              ("exterior.jpg", "hero-tanada.jpg", "zashiki.jpg", "room-futon.jpg", "bath.jpg")],
    "logo": f"{SITE_URL}/assets/img/logo-sumi.png",
    "telephone": "+81-90-5159-4280",
    "address": {"@type": "PostalAddress", "postalCode": "925-0601", "addressRegion": "石川県",
                "addressLocality": "羽咋市", "streetAddress": "菅池町ヤ2", "addressCountry": "JP"},
    # Googleマップの「古民家やどり木」（Googleビジネスプロフィールの場所）
    "hasMap": "https://www.google.com/maps?cid=13970270014922728346",
    "geo": {"@type": "GeoCoordinates", "latitude": 36.8791175, "longitude": 136.8743112},
    "checkinTime": "15:00",
    "checkoutTime": "10:00",
    "priceRange": "1組15,000円〜（2名まで同額）",
    "currenciesAccepted": "JPY",
    "paymentAccepted": "クレジットカード（Squareの決済ページ）",
    "petsAllowed": "犬のみ可",
    "amenityFeature": [
        {"@type": "LocationFeatureSpecification", "name": n, "value": True} for n in
        ("無料Wi-Fi", "無料駐車場（3台）", "エアコン", "ストーブ", "洗濯機・乾燥機（無料）",
         "ユニットバス", "キッチン（家主と共用）", "建物内禁煙")
    ],
    "sameAs": ["https://www.instagram.com/kominka_yadorigi/", "https://www.google.com/maps?cid=13970270014922728346"],
}

WEBSITE = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": f"{SITE_URL}/#website",
    "name": SITE_NAME,
    "alternateName": ["やどり木", "yadorigi"],
    "url": f"{SITE_URL}/",
    "inLanguage": "ja",
    "publisher": {"@id": f"{SITE_URL}/#lodging"},
}


def _ld(obj):
    txt = _json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return f'<script type="application/ld+json">{txt}</script>\n'


def _plain(fragment):
    t = re.sub(r"<br\s*/?>", "\n", fragment)
    t = re.sub(r"</p>\s*<p>", "\n", t)
    t = re.sub(r"<[^>]+>", "", t)
    t = html.unescape(t)
    return "\n".join(line.strip() for line in t.splitlines() if line.strip())


def faq_ld(body):
    """よくある質問ページの <details> から、FAQの構造化データを自動で作ります。"""
    items = []
    for q, a in re.findall(r'<details[^>]*>\s*<summary>(.*?)</summary>\s*<div class="a">(.*?)</div>\s*</details>', body, re.S):
        items.append({"@type": "Question", "name": _plain(q),
                      "acceptedAnswer": {"@type": "Answer", "text": _plain(a)}})
    if not items:
        return ""
    return _ld({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": items})


def breadcrumb_ld(title, url):
    return _ld({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": SITE_NAME, "item": f"{SITE_URL}/"},
        {"@type": "ListItem", "position": 2, "name": title, "item": url},
    ]})


def structured_data(name, meta, body, url):
    if meta.get("noindex") == "1":
        return ""
    if name == "index":
        return _ld(BUSINESS) + _ld(WEBSITE)
    out = breadcrumb_ld(meta.get("title", ""), url)
    if name == "faq":
        out += faq_ld(body)
    return out


# ---------------------------------------------------------------
# 短いリンク（例：https://yadorigi-noto.com/ig）
# InstagramやGoogleビジネスプロフィールに貼るためのもの。開くと、
# 「どこから来たか」の目印（UTM）付きのページへすぐ移ります。
# 増やすときは1行足して作り直すだけです。
# ---------------------------------------------------------------
SHORT_LINKS = {
    "ig":    "/?utm_source=instagram&utm_medium=social&utm_campaign=profile",
    "story": "/?utm_source=instagram&utm_medium=social&utm_campaign=story",
    "book":  "/reserve.html?utm_source=instagram&utm_medium=social&utm_campaign=dm",
    "gbp":   "/?utm_source=google&utm_medium=organic&utm_campaign=gbp",
}


def short_link_page(target):
    t = html.escape(target)
    js = _json.dumps(target)
    return f"""<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<title>{SITE_NAME}</title>
<meta http-equiv="refresh" content="0; url={t}">
<script>location.replace({js});</script>
</head>
<body>
<p><a href="{t}">{SITE_NAME}のページへ移動します</a></p>
</body>
</html>
"""


# 英語ページ（/en/）と対になるページには hreflang を入れます
EN_PAIR = {"index": "en/", "reserve": "en/reserve.html", "himi": "en/himi.html"}


def hreflang(name):
    if name not in EN_PAIR:
        return ""
    ja = f"{SITE_URL}/" if name == "index" else f"{SITE_URL}/{name}.html"
    return (f'<link rel="alternate" hreflang="ja" href="{ja}">\n'
            f'<link rel="alternate" hreflang="en" href="{SITE_URL}/{EN_PAIR[name]}">\n'
            f'<link rel="alternate" hreflang="x-default" href="{ja}">\n')


def page(name, meta, body):
    title = meta.get("title", "")
    full_title = f"{title}｜{SITE_NAME}" if title and name != "index" else f"{SITE_NAME}｜能登の原風景に泊まる 一日一組限定の古民家ゲストハウス"
    desc = meta.get("description", "石川県羽咋市神子原の古民家ゲストハウス「やどり木」。一日一組限定、最大4名。棚田の里山で、大きな古民家をひと組だけに。")
    url = f"{SITE_URL}/" if name == "index" else f"{SITE_URL}/{name}.html"
    hero = meta.get("hero") == "1"
    sticky = meta.get("sticky", "reserve")
    scripts = [s.strip() for s in meta.get("scripts", "").split(",") if s.strip()]
    noindex = '<meta name="robots" content="noindex">\n' if (PRELAUNCH or meta.get("noindex") == "1") else ""
    parts = [f"""<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
{'<base href="/">' + chr(10) if name == '404' else ''}<meta name="google-site-verification" content="9Um9lSTKtAnsai_YGigWlLWI4BKDRpiZs-wNcurOKaw">
{ga_tag()}<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{html.escape(full_title)}</title>
<meta name="description" content="{html.escape(desc)}">
{noindex}<link rel="canonical" href="{url}">
<meta property="og:type" content="{'website' if name == 'index' else 'article'}">
<meta property="og:site_name" content="{SITE_NAME}">
<meta property="og:title" content="{html.escape(full_title)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE_URL}/assets/img/ogp.jpg">
<meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F3F0E8">
<link rel="icon" href="favicon.png" type="image/png">
<link rel="apple-touch-icon" href="assets/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="{FONTS_URL.replace('&', '&amp;')}">
<link rel="stylesheet" href="assets/css/style.css?v={_ver(ROOT_CSS)}">
<link rel="stylesheet" href="assets/css/en.css?v={_ver(ROOT_CSS.replace('style.css', 'en.css'))}">
{hreflang(name)}
{structured_data(name, meta, body, url)}{meta.get('head', '')}
</head>
<body class="{'top' if name == 'index' else 'lower'}">
<a class="skip-link" href="#main">本文へ移動</a>
"""]
    if not hero:
        parts.append(header(meta.get("nav", ""), False))
    parts.append(drawer())
    if hero:
        body = body.replace("{{HEADER}}", header("", True))
    parts.append(f'<main id="main">\n{body.strip()}\n</main>')
    if meta.get("cta", "1") == "1":
        parts.append(cta_band())
    parts.append(footer())
    if sticky == "reserve":
        parts.append(STICKY_RESERVE)
    js_dir = __import__("os").path.join(__import__("os").path.dirname(ROOT_CSS), "..", "js")
    for s in ["config.js", "main.js"] + scripts:
        parts.append(f'<script src="assets/js/{s}?v={_ver(__import__("os").path.join(js_dir, s))}"></script>')
    parts.append("</body>\n</html>\n")
    return "\n".join(parts)


def main():
    pages = sorted(SRC.glob("*.html"))
    for p in pages:
        meta, body = parse(p)
        (OUT / p.name).write_text(page(p.stem, meta, body), encoding="utf-8")
    # サイトマップ
    urls = [f"{SITE_URL}/" if p.stem == "index" else f"{SITE_URL}/{p.name}"
            for p in pages if parse(p)[0].get("noindex") != "1"]
    sm = "".join(f"  <url><loc>{u}</loc></url>\n" for u in urls)
    (OUT / "sitemap.xml").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{sm}</urlset>\n',
        encoding="utf-8")
    robots = "User-agent: *\nDisallow: /\n" if PRELAUNCH else f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n"
    (OUT / "robots.txt").write_text(robots, encoding="utf-8")
    # AI向けの案内（src/llms.txt をそのまま公開）
    llms = ROOT / "src" / "llms.txt"
    if llms.exists():
        (OUT / "llms.txt").write_text(llms.read_text(encoding="utf-8"), encoding="utf-8")
    # 短いリンク
    for slug, target in SHORT_LINKS.items():
        d = OUT / slug
        d.mkdir(exist_ok=True)
        (d / "index.html").write_text(short_link_page(target), encoding="utf-8")
    print(f"{len(pages)} pages built")
    # 英語ページ（/en/）
    import build_en
    build_en.main()


if __name__ == "__main__":
    main()
