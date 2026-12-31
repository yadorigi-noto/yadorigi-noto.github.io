#!/usr/bin/env python3
"""英語ページ（/en/）の組み立て。

src/pages_en/*.html に英語用のヘッダー・メニュー・フッターをはめこんで docs/en/ に書き出します。
色・部品・GA・予約のしくみは日本語ページと同じものを使います（build.py から読み込み）。
ふだんは build.py を実行すれば、最後にこれも動きます。
"""
import html
import pathlib

import build as B

SRC = B.ROOT / "src" / "pages_en"
OUT = B.OUT / "en"
SITE_NAME = "Kominka Yadorigi"
FONTS_URL = ("https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@400;500;700"
             "&family=Zen+Old+Mincho:wght@500;600;700&family=Open+Sans:wght@300;400;600&display=swap")
PRICE_SHORT = "From ¥15,000 a night (up to 2 guests)"
NAV = [
    ("index.html#house", "The house"),
    ("index.html#good-to-know", "Good to know"),
    ("index.html#getting-here", "Getting here"),
    ("index.html#rates", "Rates"),
    ("index.html#faq", "FAQ"),
    ("index.html#contact", "Contact"),
]
# 日本語ページとの対応（言語の切り替えリンクと hreflang に使います）
JA_PAIR = {"index": "", "reserve": "reserve.html", "thanks": "thanks.html", "himi": "himi.html"}


def ja_url(name):
    return f"{B.SITE_URL}/{JA_PAIR.get(name, '')}"


def en_url(name):
    return f"{B.SITE_URL}/en/" if name == "index" else f"{B.SITE_URL}/en/{name}.html"


def lang_switch(ja, extra=""):
    """Language switch "JP / EN": English (EN) is current and dark, Japanese (JP) is a lighter link"""
    cls = "lang-switch" + (" " + extra if extra else "")
    return (f'<span class="{cls}" role="group" aria-label="Language">'
            f'<a href="{ja}" lang="ja" hreflang="ja" aria-label="日本語">JP</a>'
            '<span class="lang-sep" aria-hidden="true">/</span>'
            '<span class="lang-cur"><span aria-hidden="true">EN</span><span class="sr-only">English (current)</span></span></span>')


def header(on_photo, name):
    links = "".join(f'<a href="{h}">{l}</a>' for h, l in NAV)
    ja = "../" + JA_PAIR.get(name, "")
    switch = lang_switch(ja)
    cls = "site-header on-photo" if on_photo else "site-header"
    return f"""<header class="{cls}">
  <a class="brand" href="index.html"><span class="brand-ja">Kominka Yadorigi</span><span class="brand-en" lang="ja">古民家やどり木</span></a>
  <nav class="gnav" aria-label="Main">{links}{switch}<a class="gnav-reserve" href="reserve.html">Book</a></nav>
  {lang_switch(ja, "sp")}
  <button class="menu-btn" type="button" aria-label="Open menu" aria-controls="drawer" aria-expanded="false" data-menu-open>{B.MENU_ICON}</button>
</header>"""


def drawer(name):
    links = "".join(f'<a href="{h}">{l}</a>' for h, l in NAV)
    ja = "../" + JA_PAIR.get(name, "")
    return f"""<div class="drawer" id="drawer" hidden role="dialog" aria-modal="true" aria-label="Menu">
  <div class="drawer-top">
    <a class="brand" href="index.html" style="color:#F3F0E8"><span class="brand-ja">Kominka Yadorigi</span><span class="brand-en" lang="ja">古民家やどり木</span></a>
    <button class="menu-btn" type="button" aria-label="Close menu" data-menu-close>{B.CLOSE_ICON}</button>
  </div>
  <div class="drawer-body">
    <a class="btn-reserve" href="reserve.html">Check availability</a>
    <p class="small">One group per night · {PRICE_SHORT}</p>
  </div>
  <nav aria-label="Main (mobile)">{links}<a href="https://www.instagram.com/kominka_yadorigi/" target="_blank" rel="noopener">Instagram</a>{lang_switch(ja, "drawer-lang")}</nav>
  <div class="drawer-logo"><img src="../assets/img/logo-white.png" alt="" width="300" height="1029" loading="lazy"></div>
</div>"""


def footer():
    links = "".join(f'<a href="{h}">{l}</a>' for h, l in NAV + [("reserve.html", "Book"), ("https://www.instagram.com/kominka_yadorigi/", "Instagram"), ("../", "日本語")])
    return f"""<footer class="site-footer">
  <div class="footer-inner">
    <img class="footer-logo" src="../assets/img/logo-white.png" alt="Kominka Yadorigi" width="300" height="1029" loading="lazy">
    <nav class="fnav" aria-label="Footer">{links}</nav>
    <div class="footer-info">
      <p>Ya-2 Sugaike-machi, Hakui, Ishikawa 925-0601, Japan</p>
      <p><a href="../privacy.html" lang="ja">Privacy policy (Japanese)</a></p>
      <p><a href="../legal.html" lang="ja">Legal notice (Japanese)</a></p>
      <p class="copy">© yadorigi</p>
    </div>
  </div>
</footer>"""


STICKY = '<div class="sticky-cta"><a class="btn-reserve" href="reserve.html">Check availability</a></div>'

BUSINESS_EN = dict(B.BUSINESS, **{
    "name": SITE_NAME, "alternateName": ["古民家やどり木", "Yadorigi"],
    "description": ("A Taishō-era Azumadachi farmhouse in Mikohara, Hakui, at the gateway to the Noto Peninsula, Ishikawa, Japan. "
                    "One group per night, up to 4 guests; two tatami rooms, an irori hearth room and a lounge, about 60 m². "
                    "The host lives in the same house. Room only."),
    "url": f"{B.SITE_URL}/en/",
    "address": {"@type": "PostalAddress", "postalCode": "925-0601", "addressRegion": "Ishikawa",
                "addressLocality": "Hakui", "streetAddress": "Ya-2 Sugaike-machi", "addressCountry": "JP"},
    "priceRange": "From ¥15,000 per night (up to 2 guests)",
    "paymentAccepted": "Credit card (Square checkout)",
    "petsAllowed": "Dogs only",
    "amenityFeature": [{"@type": "LocationFeatureSpecification", "name": n, "value": True} for n in
                       ("Free Wi-Fi", "Free parking (3 cars)", "Air conditioning", "Heater", "Free washer and dryer",
                        "Unit bath", "Kitchen (shared with host)", "Non-smoking indoors")],
})


def page(name, meta, body):
    title = meta.get("title", SITE_NAME)
    full = title if name == "index" else f"{title} | {SITE_NAME}"
    desc = meta.get("description", "")
    url = en_url(name)
    hero = meta.get("hero") == "1"
    sticky = meta.get("sticky", "reserve")
    scripts = [s.strip() for s in meta.get("scripts", "").split(",") if s.strip()]
    noindex = meta.get("noindex") == "1"
    alt = "" if noindex else (f'<link rel="alternate" hreflang="en" href="{url}">\n'
                              f'<link rel="alternate" hreflang="ja" href="{ja_url(name)}">\n'
                              f'<link rel="alternate" hreflang="x-default" href="{ja_url(name)}">\n')
    ld = ""
    if name == "index":
        ld = B._ld(BUSINESS_EN) + B.faq_ld(body)
    css_v = B._ver(B.ROOT_CSS)
    en_css = B.OUT / "assets" / "css" / "en.css"
    parts = [f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="google-site-verification" content="9Um9lSTKtAnsai_YGigWlLWI4BKDRpiZs-wNcurOKaw">
{B.ga_tag()}<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{html.escape(full)}</title>
<meta name="description" content="{html.escape(desc)}">
{'<meta name="robots" content="noindex">' + chr(10) if noindex else ''}<link rel="canonical" href="{url}">
{alt}<meta property="og:type" content="website">
<meta property="og:site_name" content="{SITE_NAME}">
<meta property="og:title" content="{html.escape(full)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{B.SITE_URL}/assets/img/ogp.jpg">
<meta property="og:locale" content="en_US">
<meta property="og:locale:alternate" content="ja_JP">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F3F0E8">
<link rel="icon" href="../favicon.png" type="image/png">
<link rel="apple-touch-icon" href="../assets/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="{FONTS_URL.replace('&', '&amp;')}">
<link rel="stylesheet" href="../assets/css/style.css?v={css_v}">
<link rel="stylesheet" href="../assets/css/en.css?v={B._ver(str(en_css))}">
{ld}</head>
<body class="{'top' if name == 'index' else 'lower'}">
<a class="skip-link" href="#main">Skip to content</a>"""]
    if not hero:
        parts.append(header(False, name))
    parts.append(drawer(name))
    if hero:
        body = body.replace("{{HEADER}}", header(True, name))
    parts.append(f'<main id="main">\n{body.strip()}\n</main>')
    parts.append(footer())
    if sticky == "reserve":
        parts.append(STICKY)
    js = B.OUT / "assets" / "js"
    for s in ["config.js", "main.js"] + scripts:
        parts.append(f'<script src="../assets/js/{s}?v={B._ver(str(js / s))}"></script>')
    parts.append("</body>\n</html>\n")
    return "\n".join(parts)


def main():
    OUT.mkdir(exist_ok=True)
    pages = sorted(SRC.glob("*.html"))
    urls = []
    for p in pages:
        meta, body = B.parse(p)
        (OUT / p.name).write_text(page(p.stem, meta, body), encoding="utf-8")
        if meta.get("noindex") != "1":
            urls.append(en_url(p.stem))
    # サイトマップに英語ページを足す
    sm = B.OUT / "sitemap.xml"
    t = sm.read_text(encoding="utf-8")
    add = "".join(f"  <url><loc>{u}</loc></url>\n" for u in urls if u not in t)
    sm.write_text(t.replace("</urlset>", add + "</urlset>"), encoding="utf-8")
    print(f"{len(pages)} English pages built")


if __name__ == "__main__":
    main()
