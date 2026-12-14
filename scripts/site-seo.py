#!/usr/bin/env python3
"""Build and verify the sitemap and discovery pages without installing dependencies."""

import argparse
from datetime import date
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import urljoin, urlsplit
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://akitosite.com"
TOP_LEVEL_PAGES = ("/about/", "/games/", "/tools/", "/diagnosis/", "/business/")
FEATURED_PAGES = (
    *TOP_LEVEL_PAGES,
    "/english/",
    "/bar/december/",
    "/tools/drink-cost/",
    "/tools/conversation-topics/",
    "/tools/split-bill/",
    "/tools/team-split/",
    "/tools/party-budget/",
    "/tools/website-cost/",
    "/tools/life-cost/",
    "/tools/worth-buying/",
    "/tools/commute-cost/",
    "/tools/reverse-planner/",
    "/tools/screen-time/",
    "/tools/cook-vs-out/",
    "/tools/freelance-rate/",
    "/tools/tax-saving/",
    "/tools/take-home/",
    "/tools/income-walls/",
    "/tools/tax-return-check/",
    "/media/party-games-one-phone/",
    "/media/chinchiro-rules/",
    "/media/party-host-guide/",
    "/media/",
    "/media/nonalcohol-party-games/",
    "/media/ai-site-improvement-log/",
    "/media/darts-beginner-rules/",
    "/media/first-time-bar-guide/",
    "/media/ai-website-checklist/",
    "/media/youtube-ai-disclosure/",
    "/media/basketball-positions/",
    "/media/nba-fiba-rules-difference/",
    "/media/kpop-comeback-guide/",
    "/media/kpop-glossary/",
    "/media/spending-in-work-hours/",
    "/media/commute-vs-rent/",
    "/media/screen-time-life-years/",
    "/media/cook-vs-eating-out/",
    "/media/freelance-rate-guide/",
)


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.canonicals = []
        self.meta = {}
        self.hrefs = []
        self.h1 = 0
        self.title = ""
        self.json_ld = []
        self.capture = None
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "link" and "canonical" in attrs.get("rel", "").split():
            self.canonicals.append(attrs.get("href"))
        if tag == "meta":
            self.meta[attrs.get("name", attrs.get("property", ""))] = attrs.get("content", "")
        if tag == "a" and "href" in attrs:
            self.hrefs.append(attrs["href"])
        if tag == "h1":
            self.h1 += 1
        if tag == "title":
            self.capture = "title"
        if tag == "script" and attrs.get("type") == "application/ld+json":
            self.capture = "json_ld"

    def handle_data(self, data):
        if self.capture == "title":
            self.title += data
        if self.capture == "json_ld":
            self.json_ld.append(data)

    def handle_endtag(self, tag):
        if tag in {"title", "script"}:
            self.capture = None


def local_file(route):
    path = ROOT / route.lstrip("/")
    if route.endswith("/"):
        return path / "index.html"
    return path if path.is_file() else path.with_suffix(".html")


def build(routes):
    tree = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    seen_titles = set()
    pages = {}
    for route, lastmod in routes.items():
        if not re.fullmatch(r"/(?:[a-z0-9-]+/)*", route):
            raise ValueError(f"非対応のサイトマップURL: {route}")
        page = pages[route] = Page(local_file(route))
        url = ORIGIN + route
        if page.canonicals != [url] or "noindex" in page.meta.get("robots", "").lower():
            raise ValueError(f"canonicalまたはrobots設定を確認: {route}")
        if not page.title.strip() or page.title in seen_titles or not page.meta.get("description"):
            raise ValueError(f"titleまたはdescriptionを確認: {route}")
        seen_titles.add(page.title)
        entry = ET.SubElement(tree, "url")
        ET.SubElement(entry, "loc").text = url
        if lastmod:
            ET.SubElement(entry, "lastmod").text = date.fromisoformat(lastmod).isoformat()

    for route in FEATURED_PAGES:
        page = pages[route]
        if page.h1 != 1 or page.meta.get("og:url") != ORIGIN + route:
            raise ValueError(f"H1またはOGPのURLを確認: {route}")
        image = urlsplit(page.meta.get("og:image", ""))
        if image.netloc != "akitosite.com" or not local_file(image.path).is_file():
            raise ValueError(f"OGP画像を確認: {route}")
        for block in page.json_ld:
            json.loads(block)
        for href in page.hrefs:
            target = urlsplit(urljoin(ORIGIN + route, href))
            if target.netloc == "akitosite.com" and not local_file(target.path).is_file():
                raise ValueError(f"リンク先が存在しません: {route} → {href}")

    if not set(TOP_LEVEL_PAGES).issubset(pages["/"].hrefs):
        raise ValueError("トップのHTMLにプロフィールと各サービス一覧へのリンクが必要です。")
    not_found = Page(ROOT / "404.html")
    if "noindex" not in not_found.meta.get("robots", "") or not_found.h1 != 1 or "/" not in not_found.hrefs:
        raise ValueError("404ページのH1、noindex、トップへの導線を確認してください。")
    if f"Sitemap: {ORIGIN}/sitemap.xml" not in (ROOT / "robots.txt").read_text(encoding="utf-8").splitlines():
        raise ValueError("robots.txtにサイトマップの宣言が必要です。")
    ET.indent(tree, space="  ")
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(tree, encoding="unicode") + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="変更せず検証する")
    args = parser.parse_args()
    routes = json.loads((ROOT / "scripts/sitemap-routes.json").read_text(encoding="utf-8"))
    sitemap = ROOT / "sitemap.xml"
    try:
        output = build(routes)
        if args.check:
            if sitemap.read_text(encoding="utf-8") != output:
                raise ValueError("python3 scripts/site-seo.py でサイトマップを再生成してください。")
        else:
            sitemap.write_text(output, encoding="utf-8")
    except (ValueError, OSError) as error:
        parser.exit(1, f"{error}\n")
    print(f"SEO check OK ({len(routes)} URLs)")


if __name__ == "__main__":
    main()
