"""Read-only GET audit of known public routes. Run after both builds."""
import argparse
import csv
import re
import sys
import time
import xml.etree.ElementTree as ET
from collections import defaultdict
import json
import subprocess
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

HERE = Path(__file__).resolve().parent
ORIGINS = {"kondate": "https://aktkondate.com", "languages": "https://aktlanguages.com"}
LEGAL = {"/privacy/", "/sales/", "/korean/privacy", "/korean/terms", "/korean/tokushoho"}
PRIVATE = {"/move/", "/transfer/", "/404", "/pro/"}
OLD = {"kondate": ("/kondate/", "/", 301),
       "languages": ("/english/premium", "/premium/?app=english", 302)}
MISSING = "/seo-audit-page-does-not-exist/"
PLAN = re.compile(r'app=(english|korean|quiz|meicho|max)$')


def clean(url, origin):
    """Never store arbitrary queries, fragments, unknown hosts or dynamic path data."""
    p = urlsplit(url)
    if p.scheme + "://" + p.netloc != origin or not re.fullmatch(r'/[a-z0-9./_-]*', p.path):
        return None
    if p.query and not (p.path == "/premium/" and PLAN.fullmatch(p.query)):
        return None
    return origin + (p.path or "/") + ("?" + p.query if p.query else "")


class Page(HTMLParser):
    def __init__(self, html=""):
        super().__init__()
        self.meta = defaultdict(list)
        self.links = []
        self.active = None
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta" and a.get("name", "").lower() in ("robots", "googlebot"):
            self.meta[a["name"].lower()].append(a.get("content", ""))
        if tag == "link" and "canonical" in a.get("rel", "").lower().split():
            self.meta["canonical"].append(a.get("href", ""))
        if tag == "a" and a.get("href"):
            self.links.append(a["href"])
        if tag in ("title", "h1"):
            self.active = tag
            self.meta[tag].append("")

    def handle_endtag(self, tag):
        if tag == self.active:
            self.active = None

    def handle_data(self, data):
        if self.active:
            self.meta[self.active][-1] += data


def routes(root):
    pages = {}
    for f in root.rglob("*.html"):
        relative = "/" + f.relative_to(root).as_posix()
        path = relative[:-len("index.html")] if f.name == "index.html" else relative.removesuffix(".html")
        pages[path] = f
    return pages


def sitemap(xml):
    return [n.text or "" for n in ET.fromstring(xml).findall("{*}url/{*}loc")]


class Robots:
    """Googlebot matching for the ASCII paths in these bundles, including * and $."""
    def __init__(self, body):
        self.groups = []
        self.maps = []
        agents, rules = [], []
        for raw in body.splitlines():
            name, sep, value = raw.split("#",1)[0].partition(":")
            name, value = name.strip().lower(), value.strip()
            if not sep:
                continue
            if name == "sitemap":
                self.maps.append(value)
            elif name == "user-agent":
                if rules:
                    self.groups.append((agents,rules))
                    agents,rules = [],[]
                agents.append(value.lower())
            elif name in ("allow","disallow") and agents:
                rules.append((value,name=="allow"))
        self.groups.append((agents,rules))

    def site_maps(self):
        return self.maps

    def can_fetch(self, agent, url):
        p = urlsplit(url)
        path = p.path + ("?"+p.query if p.query else "")
        groups = [rules for agents,rules in self.groups if agent.lower() in agents]
        if not groups:
            groups = [rules for agents,rules in self.groups if "*" in agents]
        matches = [(0,True)]
        for rules in groups:
            for pattern, allow in rules:
                if not pattern:
                    continue
                expr = ".*".join(re.escape(part) for part in pattern.removesuffix("$").split("*"))
                if re.match(expr + ("$" if pattern.endswith("$") else ""),path):
                    matches.append((len(pattern),allow))
        return max(matches)[1]


def forbidden(*values):
    return bool(re.search(r'(?:^|[,:\s])(?:noindex|none)(?:$|[,\s])', ",".join(values), re.I))


def public_slug(url):
    return bool(re.fullmatch(r'/(articles|guide|recipes|lessons)/[a-z]+(?:-[a-z]+)*/', urlsplit(url).path))


def static_redirects(root):
    for line in (root / "_redirects").read_text().splitlines():
        fields = line.split()
        if fields and re.fullmatch(r"/[a-z./_-]*",fields[0]):
            yield fields[0]


def safe_paths(root, site):
    pages = routes(root)
    paths = set(pages) | {OLD[site][0], MISSING, "/sitemap.xml", "/robots.txt"}
    paths.update(static_redirects(root))
    for f in pages.values():
        paths.add("/" + f.relative_to(root).as_posix())
    paths.update(p.rstrip("/") for p in pages if p.endswith("/") and p != "/")
    paths.update("/premium/?app=" + k for k in ("english","korean","quiz","meicho","max") if site == "languages")
    return paths


class ManualRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def get(url):
    opener = build_opener(ManualRedirect())
    for attempt in range(2):
        try:
            try:
                response = opener.open(Request(url, headers={"User-Agent": "AKT-SEO-Audit/1.0"}), timeout=12)
            except HTTPError as error:
                response = error
            with response:
                return response.code, response.headers, response.read(6_000_000).decode("utf-8", "replace")
        except (URLError, OSError):
            if attempt:
                return 0, {}, ""
            time.sleep(0.5)


def audit(site):
    origin = ORIGINS[site]
    root = HERE / "dist" / site
    allowed = {origin + p for p in safe_paths(root, site)}
    cache = {}
    def fetch(url):
        if url not in cache:
            cache[url] = get(url)
        return cache[url]
    sm = origin + "/sitemap.xml"
    rb = origin + "/robots.txt"
    rs, _, body = fetch(rb)
    policy = Robots(body)
    ss, _, xml = fetch(sm)
    try:
        listed = sitemap(xml) if ss == 200 else []
    except ET.ParseError:
        listed = []
    # Only request paths known to the build or simple editorial slugs from the sitemap.
    for url in listed:
        if clean(url, origin) == url and public_slug(url):
            allowed.add(url)
    seeds = {origin+p for p in routes(root)} | {sm,rb,origin+MISSING,origin+OLD[site][0]}
    seeds.update(origin+p for p in static_redirects(root))
    for path, file in routes(root).items():
        for link in Page(file.read_text()).links:
            target = clean(urljoin(origin+path,link),origin)
            if target in allowed:
                seeds.add(target)
    seeds.update(u for u in listed if u in allowed)
    sources = defaultdict(set)
    pending = set(seeds)
    rows = {}
    expected = set(routes(root))
    while pending:
        url = min(pending)
        pending.remove(url)
        if url in rows:
            continue
        current = url
        seen = []
        issues = []
        first_page = None
        while True:
            status, hdr, body = fetch(current)
            location = clean(urljoin(current,hdr.get("Location","")), origin) if hdr.get("Location") else ""
            if location not in allowed:
                location = "" if not hdr.get("Location") else "[redacted]"
            if not seen:
                first, first_location, first_x = status, location, hdr.get("X-Robots-Tag","")
                first_page = Page(body if "html" in hdr.get("Content-Type","") else "")
            if not 300 <= status < 400:
                break
            if location not in allowed or location in seen or len(seen) >= 5:
                issues.append("redirect-target/loop/limit")
                break
            seen.append(current)
            pending.add(location)
            current = location
        page = Page(body if "html" in hdr.get("Content-Type","") else "")
        for link in page.links:
            target = clean(urljoin(current,link), origin)
            if target and public_slug(target):
                allowed.add(target)
            if target in allowed and target != current:
                sources[target].add(current)
                pending.add(target)
        path = urlsplit(url).path
        canon = [clean(c,origin) or "[invalid/redacted]" for c in page.meta["canonical"]]
        x = ", ".join(hdr.get_all("X-Robots-Tag",[]) if hasattr(hdr,"get_all") else [])
        excluded = forbidden(*page.meta["robots"],*page.meta["googlebot"],x)
        crawl = policy.can_fetch("Googlebot",url)
        if not status or status >= 500 or status == 429:
            cat, reason = "E","通信・配信状態未確定"
        elif first in (301,302,303,307,308):
            cat, reason = "C","旧URL・表記正規化"
            if len(seen)>1 or status!=200:
                issues.append("redirect-chain/status")
        elif path in LEGAL or "?" in url:
            cat, reason = "E","法務方針または料金選択用パラメータ"
        elif path in PRIVATE or path == MISSING:
            cat, reason = "B","移行・会員・エラー画面"
            if not excluded:
                issues.append("missing-noindex")
        elif url in (sm,rb):
            cat, reason = "E","クロール制御ファイル"
        else:
            cat, reason = "A","公開コンテンツ"
        if path in expected and first != 200:
            issues.append("built-route-status")
        if path=="/pro/" and not forbidden(x):
            issues.append("pro-header")
        if first==200 and cat!="E" and not crawl:
            issues.append("crawl-denied")
        if url in listed and (path in PRIVATE | LEGAL or "?" in url):
            issues.append("sitemap-policy")
        if cat == "A" and url not in listed:
            issues.append("public-missing")
        if "?" in url and canon != [origin + path]:
            issues.append("parameter-canonical")
        if path.startswith("/korean/") and path in LEGAL and not excluded:
            issues.append("missing-legal-noindex")
        if cat=="A" or url in listed:
            if excluded: issues.append("noindex")
            if not crawl: issues.append("robots")
            if canon != [url]: issues.append("canonical")
            if first!=200: issues.append("status")
            if not any(page.meta["title"]): issues.append("title")
        if path == MISSING and status!=404: issues.append("404-status")
        if url==rb and (rs!=200 or policy.site_maps()!=[sm]): issues.append("robots-file")
        if url==sm and (not listed or len(set(listed))!=len(listed) or set(listed)-allowed): issues.append("sitemap-file")
        if path==OLD[site][0] and (first,first_location)!=(OLD[site][2],origin+OLD[site][1]):
            issues.append("legacy-route")
        if status and issues: cat = "D"
        if issues and cat == "D":
            reason += "（検出内容はissues列）"
        rows[url] = dict(first_robots=" | ".join(first_page.meta["robots"]),
                         first_googlebot=" | ".join(first_page.meta["googlebot"]),
                         first_canonical=" | ".join(clean(c,origin) or "[invalid/redacted]" for c in first_page.meta["canonical"]),
                         first_title=" ".join(first_page.meta["title"]),first_h1=" ".join(first_page.meta["h1"]), site=site,url=url,category=cat,reason=reason,status=first,location=first_location,
                         redirects=len(seen),final_url=current,final_status=status,first_x_robots=first_x,
                         x_robots=x,robots=" | ".join(page.meta["robots"]),googlebot=" | ".join(page.meta["googlebot"]),
                         canonical=" | ".join(canon),title=" ".join(page.meta["title"]),h1=" ".join(page.meta["h1"]),
                         crawl=crawl if rs==200 else "未確認",sitemap=url in listed,issues=" ".join(issues))
    for url,row in rows.items():
        row["sources"]=" ".join(sorted(sources[url]))
        if row["sources"] and row["redirects"]:
            row.update(category="D",reason="内部リンクが転送元を参照",issues=(row["issues"]+" internal-redirect").strip())
    return rows.values()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv",type=Path)
    parser.add_argument("--render",action="store_true",help="Compare HTML with a fresh Chromium DOM (requires Playwright)")
    args = parser.parse_args()
    rows = [row for site in ORIGINS for row in audit(site)]
    rendered = {}
    if args.render:
        targets = sorted({r["final_url"] for r in rows if r["title"]})
        result = subprocess.run(["node",str(HERE/"seo_render.cjs")],input=json.dumps({"urls":targets,"allowed":[r["url"] for r in rows]}),
                                capture_output=True,text=True,check=True)
        rendered = json.loads(result.stdout)
    dynamic_sources = defaultdict(set)
    for source, snapshot in rendered.items():
        for target in snapshot.get("links",[]):
            if target != source:
                dynamic_sources[target].add(source)
    for row in rows:
        row["js_sources"] = " ".join(sorted(dynamic_sources[row["url"]]))
        if row["redirects"] and row["js_sources"] and "internal-redirect" not in row["issues"]:
            row.update(category="D",reason="実行後の内部リンクが転送元を参照",issues=(row["issues"]+" internal-redirect").strip())
        dom = rendered.get(row["final_url"],{})
        row["js_changes"] = dom.get("changes","未確認" if row["title"] else "対象外")
        if row["sitemap"] and (dom.get("excluded") or dom.get("unsafeCanonical")):
            row.update(category="D",issues=(row["issues"]+" rendered-meta").strip())
        if row["url"].endswith("?app=english") and dom and dom.get("selected") != "英語":
            row.update(category="D",issues=(row["issues"]+" english-selection").strip())
    with args.csv.open("w",encoding="utf-8-sig",newline="") as stream:
        writer = csv.DictWriter(stream,fieldnames=list(rows[0]),lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    network = any(r["final_status"] in (0,429) or r["final_status"]>=500 for r in rows)
    incomplete = args.render and any(r["js_changes"] == "未確認" for r in rows)
    sys.exit(2 if network or incomplete else int(any(r["category"]=="D" for r in rows)))
