"""Run after both builds. Validate local dependencies and publication boundaries."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
import json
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
    origin = "https://aktlanguages.com" if site=="languages" else "https://kondate.akitosite.com"
    assert (root / "move/index.html").exists() == (site == "languages")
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
        assert all(marker in plans for marker in ('id="compare"', 'id="stock"', 'id="notice"', 'mailto:', 'href="/pro/"'))
        for path in ("index.html", "guide/index.html", "recipes/index.html"):
            content = (root / path).read_text()
            assert 'href="/plans/' in content and 'href="/pro/"' not in content
        assert 'kp-banner' in (root / "index.html").read_text()
    else:
        assert not (root / "kondate").exists()
        assert 'data-buy="' not in (root / "korean/index.html").read_text()
    print(site, "OK")
