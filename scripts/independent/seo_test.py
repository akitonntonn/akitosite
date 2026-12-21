"""Offline release gate. Run after both independent builds, from any directory."""
from datetime import datetime, timedelta, timezone
from fnmatch import fnmatchcase
import json
from pathlib import Path
import tempfile
import unittest
from urllib.parse import urljoin, urlsplit
from unittest.mock import patch
from email.message import Message
import seo_audit

from seo_audit import HERE, LEGAL, OLD, ORIGINS, PRIVATE, Page, forbidden, Robots, routes, sitemap


def header_rules(text):
    pattern = None
    for line in text.splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if not line[0].isspace():
            pattern = line.strip()
        elif line.strip().lower().startswith("x-robots-tag:"):
            yield pattern, line.split(":", 1)[1].strip()


def unpublished():
    today = datetime.now(timezone(timedelta(hours=9))).date().isoformat()
    pending = list((HERE / "kondate_reviewed").glob("*.json"))
    pending += [p for p in (HERE / "kondate_research").glob("*.json")
                if json.loads(p.read_text())["date"] > today]
    return {"/articles/" + p.stem + "/" for p in pending}


def inspect(root, site, drafts=()):
    origin = ORIGINS[site]
    pages = routes(root)
    listed = sitemap((root / "sitemap.xml").read_text())
    policy = Robots((root / "robots.txt").read_text())
    rules = list(header_rules((root / "_headers").read_text()))
    errors = set()
    def flag(code, path=""):
        errors.add((code, path))
    if not listed or len(set(listed)) != len(listed):
        flag("sitemap-size/duplicate")
    if policy.site_maps() != [origin + "/sitemap.xml"]:
        flag("robots-sitemap")
    required = {"/move/", "/transfer/"} | ({"/pro/"} if site=="kondate" else {p for p in LEGAL if p.startswith("/korean/")})
    for missing in required.difference(pages):
        flag("missing-exclusion-page",missing)
    if "/404" not in pages:
        flag("404-fallback")
    redirects = {}
    for line in (root / "_redirects").read_text().splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        src, dest, status = line.split()
        redirects[src] = (dest, int(status))
    old, dest, status = OLD[site]
    if redirects.get(old) != (dest, status):
        flag("legacy-route",old)

    def redirected(path):
        return any(fnmatchcase(path,pattern) for pattern in redirects)

    for src,(dest,status) in redirects.items():
        target = urlsplit(dest).path
        if redirected(target) or target not in pages:
            flag("redirect-chain/target",src)
    for url in listed:
        path = urlsplit(url).path
        if url != origin + path:
            flag("sitemap-origin/query",path)
        if path not in pages or redirected(path):
            flag("sitemap-status",path)
        if path in PRIVATE | LEGAL or path.startswith("/pro/"):
            flag("sitemap-policy",path)
    for path in drafts:
        if path in pages or origin+path in listed:
            flag("unpublished",path)
    for path, file in pages.items():
        doc = Page(file.read_text())
        url = origin + path
        private = path in PRIVATE or path.startswith("/pro/") or path in LEGAL and path.startswith("/korean/")
        hdr = [v for pattern,v in rules if fnmatchcase(path,pattern)]
        excluded = forbidden(*hdr,*doc.meta["robots"],*doc.meta["googlebot"])
        if private and not excluded:
            flag("private-indexable",path)
        if path.startswith("/pro/") and not forbidden(*hdr):
            flag("pro-header",path)
        if not policy.can_fetch("Googlebot",url):
            flag("crawl-denied",path)
        if url in listed or not private and path not in LEGAL:
            if url not in listed: flag("public-missing",path)
            if excluded: flag("public-noindex",path)
            if doc.meta["canonical"] != [url]: flag("canonical",path)
            if not any(t.strip() for t in doc.meta["title"]): flag("title",path)
        for href in doc.links:
            target = urlsplit(urljoin(url,href))
            if target.netloc != urlsplit(origin).netloc:
                continue
            link = target.path or "/"
            if redirected(link) or link.endswith(".html") or link+"/" in pages and link not in pages:
                flag("internal-redirect",path)
            elif link not in pages and not (root / link.lstrip("/")).is_file():
                flag("broken-link",path)
    return errors


class Release(unittest.TestCase):
    def test_bundles(self):
        for site in ORIGINS:
            with self.subTest(site=site):
                self.assertEqual(inspect(HERE/"dist"/site, site, unpublished() if site=="kondate" else ()), set())

    def test_http_404_and_network(self):
        # Replay HTTP outcomes without a socket. Status 0 signals a transport error.
        origin = ORIGINS["kondate"]
        root = HERE/"dist"/"kondate"
        pages = routes(root)
        for probe,category in [(404,"B"),(200,"D"),(0,"E")]:
            def fixture(url):
                path = urlsplit(url).path
                headers = Message()
                headers["Content-Type"] = "text/html"
                if path == seo_audit.MISSING:
                    return probe,headers,pages["/404"].read_text() if probe else ""
                if path == "/kondate/":
                    headers["Location"]="/"
                    return 301,headers,""
                if path == "/pro/":
                    headers["X-Robots-Tag"]="noindex"
                file = pages.get(path,root/path.lstrip("/"))
                return 200,headers,file.read_text()
            with self.subTest(status=probe), patch.object(seo_audit,"get",fixture):
                rows = {r["url"]:r for r in seo_audit.audit("kondate")}
                self.assertEqual(rows[origin+seo_audit.MISSING]["category"],category)
                self.assertEqual(rows[origin+"/kondate/"]["redirects"],1)

    def test_mutations(self):
        origin = ORIGINS["kondate"]
        canonical = '<link rel="canonical" href="'+origin+'/">'
        home = '<title>Home</title>'+canonical
        xml = '<urlset><url><loc>'+origin+'/</loc></url></urlset>'
        hidden = '<meta name="robots" content="noindex">'
        base = {"index.html":home, "404.html":hidden, "move/index.html":hidden, "transfer/index.html":hidden, "pro/index.html":"private",
                "sitemap.xml":xml, "robots.txt":"User-agent: *\nAllow: /\nSitemap: "+origin+"/sitemap.xml",
                "_headers":"/pro/*\n  X-Robots-Tag: noindex", "_redirects":"/kondate/ / 301"}
        cases = [
            ("sitemap.xml",xml.replace("</urlset>",xml[8:]),"sitemap-size/duplicate"),
            ("sitemap.xml",xml.replace(origin, "https://akitosite.com"),"sitemap-origin/query"),
            ("sitemap.xml",xml.replace("/</loc>", "/kondate/</loc>"),"sitemap-status"),
            ("sitemap.xml",xml.replace("/</loc>", "/move/</loc>"),"sitemap-policy"),
            ("sitemap.xml",xml.replace("/</loc>", "/articles/draft/</loc>"),"unpublished"),
            ("index.html",home+hidden,"public-noindex"),
            ("index.html",home+'<meta name="googlebot" content="none">',"public-noindex"),
            ("index.html",home.replace(canonical,""),"canonical"),
            ("index.html",home+canonical,"canonical"),
            ("index.html",home.replace(origin,origin+"/wrong"),"canonical"),
            ("index.html",home.replace(origin,"https://akitosite.com"),"canonical"),
            ("index.html",canonical,"title"),
            ("index.html",home+'<a href="/wrong/">wrong</a>',"broken-link"),
            ("index.html",home+'<a href="/kondate/">old</a>',"internal-redirect"),
            ("_headers","/*\n X-Robots-Tag: noindex","public-noindex"),
            ("_headers","","pro-header"),
            ("_redirects","/kondate/ /old 301\n/old / 301","redirect-chain/target"),
            ("_redirects","/kondate/ /kondate/ 301","redirect-chain/target"),
            ("_redirects","","legacy-route"),
            ("robots.txt",base["robots.txt"].replace("Allow: /","Disallow: /"),"crawl-denied"),
            ("robots.txt",base["robots.txt"]+"\nDisallow: /pro/*","crawl-denied"),
            ("robots.txt",base["robots.txt"].replace(origin,"https://akitosite.com"),"robots-sitemap"),
            ("move/index.html","private","private-indexable"),
            ("404.html",None,"404-fallback"),
            ("transfer/index.html",None,"missing-exclusion-page"),
            ("articles/draft/index.html",home,"unpublished"),
            ("recipes/new/index.html",home,"public-missing"),
        ]
        for key,value,expected in [(None,None,None)]+cases:
            with self.subTest(key=key,issue=expected), tempfile.TemporaryDirectory() as tmp:
                files = base.copy()
                if key and value is None: del files[key]
                elif key: files[key]=value
                root=Path(tmp)
                for name,html in files.items():
                    (root/name).parent.mkdir(parents=True,exist_ok=True)
                    (root/name).write_text(html)
                errors=inspect(root,"kondate",{"/articles/draft/"})
                if expected: self.assertIn(expected,{code for code,_ in errors})
                else: self.assertEqual(errors,set())


if __name__ == "__main__":
    unittest.main()
