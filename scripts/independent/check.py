"""Run after both builds. Validate local dependencies and publication boundaries."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
import json
import struct
import os
from scenes import SCENES
import xml.etree.ElementTree as ET


class Links(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.urls = []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        for name in ("href", "src", "poster"):
            if attrs.get(name):
                self.urls.append(attrs[name])


for site in ("languages", "kondate"):
    root = Path(__file__).parent / "dist" / site
    origin = "https://aktlanguages.com" if site=="languages" else os.environ.get("KONDATE_ORIGIN", "https://aktkondate.com")
    assert (root / "move/index.html").exists()
    for page in root.rglob("*.html"):
        text = page.read_text(encoding="utf-8")
        assert ("adsbygoogle" not in text or (site=="kondate" and page.parent.name in ("guide","recipes"))) and "site-frame:header" not in text, page
        for link in Links(text).urls:
            url = urlsplit(urljoin(origin + "/" + page.relative_to(root).as_posix(), link))
            if url.hostname == urlsplit(origin).hostname:
                target = root / url.path.lstrip("/")
                if target.is_dir():
                    target = target / "index.html"
                assert target.is_file() or target.with_suffix(".html").is_file(), (page, link)
    for loc in ET.parse(root / "sitemap.xml").iterfind(".//{*}loc"):
        assert loc.text.startswith(origin + "/")
    assert (root / "transfer/index.html").exists()
    assert (root / "_worker.js").exists()
    if site == "kondate":
        assert json.loads((root / "manifest.webmanifest").read_text())["scope"] == "/"
        assert not (root / "korean").exists()
        plans = (root / "plans/index.html").read_text()
        assert all(marker in plans for marker in ('id="compare"', 'id="stock"', 'id="notice"', 'href="/pro/#join"', '月額480円（税込）', 'href="/sales/"', 'href="/pro/"'))
        for path in ("index.html", "guide/index.html", "recipes/index.html"):
            content = (root / path).read_text()
            assert 'href="/plans/' in content and 'href="/pro/"' not in content
        for path in ("index.html", "plans/index.html", "pro/index.html"):
            content = (root / path).read_text()
            assert not any(stale in content for stale in ("公開準備中", "月額480円予定", "運営者限定", "公開案内を希望")), path
        assert 'kp-banner' in (root / "index.html").read_text()
    else:
        assert not (root / "kondate").exists()
        assert 'data-buy="' not in (root / "korean/index.html").read_text()
    print(site, "OK")

study = Path(__file__).parent / "dist/languages"
home = (study / "index.html").read_text()
sitemap = (study / "sitemap.xml").read_text()
assert len({s["slug"] for s in SCENES}) == 6
catalog = (study / "lessons/index.html").read_text()
assert "{{" not in home + catalog
assert 'class="drill"' not in home and 'class="scene"' not in home
assert 'href="/lessons/"' in home and 'href="/premium/"' in home
assert "https://aktlanguages.com/lessons/" in sitemap
assert 'aria-label="パンくず"' in catalog and 'aria-label="パンくず"' in (study/"premium/index.html").read_text()
assert catalog.count('class="scene"') == 6 and 'id="practice"' in catalog
for scene in SCENES:
    path = f'/lessons/{scene["slug"]}/'
    assert path in catalog and f"https://aktlanguages.com{path}" in sitemap
    text = (study / path.strip("/") / "index.html").read_text()
    assert f'rel="canonical" href="https://aktlanguages.com{path}"' in text
    assert text.count('class="phrase"') == (len(scene["lines"]) + 1) * 2
    assert len(scene["quiz"]) == 2
    for prompt, answer, choices, explanation in scene["quiz"]:
        assert prompt in text and explanation in text
        assert answer in choices and len(set(choices)) == 3
        for lang in (2, 3):
            assert len({scene["lines"][i][lang] for i in choices}) == 3
assert 'href="/about/"' in home and 'href="mailto:' in (study / 'about/index.html').read_text()
assert '広告を配信していません' in (study / 'korean/privacy.html').read_text()
print("Lessons OK")

# The seller listed at the site root and the AdSense ownership tag must agree.
seller = (study / "ads.txt").read_text().strip().split(", ")
assert seller == ["google.com", "pub-7692472736078099", "DIRECT", "f08c47fec0942fa0"]
for page in study.rglob("*.html"):
    html = page.read_text()
    head = html.split("</head>", 1)[0]
    assert head.count(f'<meta name="google-adsense-account" content="ca-{seller[1]}">') == 1, page
    assert "pagead2.googlesyndication.com" not in html, page
print("AdSense verification OK")

for slug in ("quiz", "meicho"):
    route = f"/{slug}/"
    assert f'href="{route}"' in home and "https://aktlanguages.com" + route in sitemap
    app = (study / slug / "index.html").read_text()
    assert f'rel="canonical" href="https://aktlanguages.com{route}"' in app
assert "renderLearn(" in (study / "meicho/index.html").read_text()
assert "https://akitosite.com/meicho/" in (study / "meicho/index.html").read_text()
assert (study / "quiz/ocr/jpn.traineddata.gz").is_file()
assert (study / "quiz/ocr/eng.traineddata.gz").is_file()
assert (study / "quiz/ocr/kor.traineddata.gz").is_file()
for slug in ("", "premium", "quiz", "meicho", "mix"):
    card = "assets/share/" + (slug or "languages") + ".png"
    html = (study / slug / "index.html").read_text()
    assert html.count('property="og:image"') == html.count('name="twitter:image"') == 1
    assert html.count('content="https://aktlanguages.com/' + card + '"') == 2
    assert struct.unpack(">II", (study/card).read_bytes()[16:24]) == (1200, 630)
assert (study / "quiz/ocr/tesseract-core-lstm.wasm.js").is_file()
assert "connect-src 'self'" in (study / "_headers").read_text().split("/quiz/*")[1]
assert not (root / "quiz").exists()
print("Quiz routes and assets OK")

assert "/api/plans/*" in json.loads((study/"_routes.json").read_text())["include"]
for slug in ("korean","english","quiz","meicho","mix","premium"):
    assert (study/slug/"index.html").read_text().count('src="/assets/access.js"') == 1, slug
assert not (study/"premium/api.js").exists()
assert not (study/"english/membership.js").exists()
assert "共通プレミアム" not in (study/"korean/tokushoho.html").read_text()
assert "AKT_STRIPE_SECRET_KEY" in (study/"_worker.js").read_text()
assert "AKT_STRIPE_SECRET_KEY" not in (root/"_worker.js").read_text()
print("Independent premium routes OK")

assert "1,280円" in (study/"korean/tokushoho.html").read_text()
assert "9,800円" in (study/"korean/terms.html").read_text()
assert (study/"mix/books.js").read_text().count("{t:") == 1000
assert "MIX_BOOKS" in (study/"mix/mix.js").read_text()
assert not (study/"premium/events.js").exists()
assert not (root/"mix").exists()
print("MAX, mixed reviews and pricing OK")

# Pin each installed shortcut to its own app, including the iOS touch icon.
from install_apps import APPS
for app, (label, _) in APPS.items():
    start = "/" if app == "home" else f"/{app}/"
    folder = study / start.lstrip("/")
    html = (folder / "index.html").read_text()
    assert html.count('rel="manifest"') == html.count('rel="apple-touch-icon"') == 1
    assert f'href="{start}manifest.webmanifest"' in html
    assert f'href="{start}apple-touch-icon.png?v=2"' in html
    info = json.loads((folder / "manifest.webmanifest").read_text())
    assert info["name"] == label and info["start_url"] == info["scope"] == info["id"] == start
    for n in (180,192,512):
        name = "apple-touch-icon.png" if n == 180 else f"icon-{n}.png"
        png = (folder / name).read_bytes()
        assert png[:8] == b"\x89PNG\r\n\x1a\n" and struct.unpack(">II",png[16:24]) == (n,n)
        if n != 180:
            assert any(x["src"]==start+name+"?v=2" and x["sizes"]==f"{n}x{n}" for x in info["icons"])
print("Six independent home screen shortcuts and 18 PNGs OK")

areas = {"korean", "english", "meicho", "quiz", "mix"}
for area in areas:
    html = (study / area / "index.html").read_text()
    assert 'class="sf-top"' not in html and 'class="sf-end"' not in html
    assert html.count('id="legal"') == html.count('<footer class="study-foot">') == 1
    assert html.count('href="/assets/study-footer.css"') == 1
    footer = html.split('<footer class="study-foot">')[1].split('</footer>')[0]
    plan = "max" if area == "mix" else area
    expected = {"/", "/lessons/", f"/premium/?app={plan}", "/transfer/", "/about/",
                "/korean/terms", "/korean/privacy", "/korean/tokushoho"}
    expected.update(f"/{other}/" for other in areas if other != area)
    assert set(Links(footer).urls) == expected and len(Links(footer).urls) == len(expected), area
print("Five study footers OK")
