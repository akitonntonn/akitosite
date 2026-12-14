#!/usr/bin/env python3
"""Apply the shared site frame (fonts, header, footer) to every public page.

The script is idempotent: managed blocks are wrapped in
<!-- site-frame:NAME --> ... <!-- /site-frame:NAME --> comments and are
rewritten on every run. Run `python3 scripts/site-frame.py --check` in CI-like
checks to confirm that every page is up to date.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSION = "20261214"

# Pages that are edited by another owner right now, or that are not site pages.
EXCLUDE = {
    "bar/december/index.html",
}
EXCLUDE_DIRS = ("karada/", "node_modules/", "docs/", "scripts/", "functions/", "work/")

NAV = [
    ("/games/", "ゲーム"),
    ("/tools/", "便利ツール"),
    ("/media/", "記事"),
    ("/diagnosis/", "診断"),
    ("/business/", "事業"),
]
FOOTER = [
    ("/", "トップ"),
    ("/about/", "プロフィール"),
    ("/games/", "ゲーム"),
    ("/tools/", "便利ツール"),
    ("/media/", "記事"),
    ("/diagnosis/", "診断"),
    ("/business/", "事業"),
    ("/privacy/", "プライバシーポリシー"),
]
# Which nav item is "current" for a page path prefix.
CURRENT = [
    ("/games/", "/games/"),
    ("/tools/", "/tools/"),
    ("/pomodoro/", "/tools/"),
    ("/meicho/", "/tools/"),
    ("/papers/", "/tools/"),
    ("/hininchi/", "/tools/"),
    ("/money-game/", "/tools/"),
    ("/kondate/", "/tools/"),
    ("/korean/", "/tools/"),
    ("/english/", "/tools/"),
    ("/mix/", "/tools/"),
    ("/media/", "/media/"),
    ("/diagnosis/", "/diagnosis/"),
    ("/nba-shindan/", "/diagnosis/"),
    ("/kpop-shindan/", "/diagnosis/"),
    ("/business/", "/business/"),
    ("/web/", "/business/"),
    ("/career/", "/business/"),
    ("/realestate/", "/business/"),
    ("/consult/", "/business/"),
]

FONT_URL = "https://fonts.googleapis.com/css2?family=Dela+Gothic+One&display=swap"
HEAD = f"""<!-- site-frame:head -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="{FONT_URL}" media="print" onload="this.media='all'">
  <noscript><link rel="stylesheet" href="{FONT_URL}"></noscript>
  <link rel="stylesheet" href="/assets/site-frame.css?v={VERSION}">
  <!-- /site-frame:head -->"""

# Google Fonts families that the frame replaces. Korean families stay.
DROP_FAMILIES = (
    "Inter", "Inter+Tight", "JetBrains+Mono", "Noto+Sans+JP", "Space+Grotesk",
    "Zen+Kaku+Gothic+New", "Zen+Maru+Gothic", "Dela+Gothic+One", "M+PLUS+Rounded+1c",
)

# Literal font-family values written in page CSS -> frame variables.
FONT_REWRITES = [
    ('"Dela Gothic One","Zen Kaku Gothic New",sans-serif', "var(--sf-heading)"),
    ('"Dela Gothic One","Zen Maru Gothic",sans-serif', "var(--sf-heading)"),
    ('"Dela Gothic One",sans-serif', "var(--sf-heading)"),
    ('Inter,"Noto Sans JP",sans-serif', "var(--sf-body)"),
    ('Inter,"Noto Sans JP"', "var(--sf-body)"),
    ('"Noto Sans JP",system-ui,sans-serif', "var(--sf-body)"),
    ('"Avenir Next",system-ui,sans-serif', "var(--sf-body)"),
]
FONT_INTER_ONLY = re.compile(r"font-family:\s*Inter(?=\s*[;}])")


def page_path(rel: str) -> str:
    if rel == "index.html":
        return "/"
    if rel.endswith("/index.html"):
        return "/" + rel[: -len("index.html")]
    return "/" + rel


def current_for(path: str) -> str | None:
    for prefix, target in CURRENT:
        if path.startswith(prefix):
            return target
    return None


def header_html(path: str) -> str:
    cur = current_for(path)
    def attr(href: str) -> str:
        if href != cur:
            return ""
        return ' aria-current="page"' if path == href else ' aria-current="true"'

    links = "".join(f'<a href="{href}"{attr(href)}>{label}</a>' for href, label in NAV)
    return f"""<!-- site-frame:header -->
  <header class="sf-top">
    <div class="sf-in">
      <a class="sf-logo" href="/"><span aria-hidden="true">AS</span>AKITO SAKAI</a>
      <nav class="sf-nav" aria-label="サイト全体">{links}</nav>
    </div>
  </header>
  <!-- /site-frame:header -->"""


def footer_html(extra: list[tuple[str, str]]) -> str:
    known = {h for h, _ in FOOTER}
    items = list(FOOTER) + [(h, t) for h, t in extra if h not in known]
    links = "".join(f'<a href="{h}">{t}</a>' for h, t in items)
    return f"""<!-- site-frame:footer -->
  <footer class="sf-end">
    <div class="sf-in">
      <a class="sf-logo" href="/"><span aria-hidden="true">AS</span>AKITO SAKAI</a>
      <nav class="sf-links" aria-label="サイトの案内">{links}</nav>
      <p class="sf-copy">© AKITO SAKAI</p>
    </div>
  </footer>
  <!-- /site-frame:footer -->"""


def block(name: str) -> re.Pattern:
    return re.compile(rf"[ \t]*<!-- site-frame:{name} -->.*?<!-- /site-frame:{name} -->\n?", re.S)


def clean_font_link(match: re.Match) -> str:
    tag = match.group(0)
    url = re.search(r'href="([^"]+)"', tag).group(1)
    fams = re.findall(r"family=([^&]+)", url)
    keep = [f for f in fams if f.split(":")[0] not in DROP_FAMILIES]
    if not keep:
        return ""
    new_url = "https://fonts.googleapis.com/css2?" + "&".join("family=" + f for f in keep) + "&display=swap"
    return tag.replace(url, new_url)


FONT_LINK = re.compile(r'[ \t]*<link[^>]+href="https://fonts\.googleapis\.com/css2\?[^"]+"[^>]*>\n?')
NOSCRIPT_FONT = re.compile(r'[ \t]*<noscript>\s*<link[^>]+fonts\.googleapis\.com/css2[^>]*>\s*</noscript>\n?')
PRECONNECT = re.compile(r'[ \t]*<link rel="preconnect" href="https://fonts\.(googleapis|gstatic)\.com"[^>]*>\n?')
HUB_HEADER = re.compile(r'[ \t]*<header class="site-top">.*?</header>\n?', re.S)
HUB_FOOTER = re.compile(r'[ \t]*<footer class="site-end">(.*?)</footer>\n?', re.S)


def _font_link(m: re.Match) -> str:
    kept = clean_font_link(m)
    return kept.rstrip() + "\n" if kept else ""


def apply(text: str, rel: str) -> str:
    path = page_path(rel)
    head_part, rest = text.split("</head>", 1)
    # Remove any managed block first so we can clean old font links safely.
    head_part = block("head").sub("", head_part)
    head_part = NOSCRIPT_FONT.sub(lambda m: "" if not re.search(r"Black\+Han|Noto\+Sans\+KR", m.group(0)) else m.group(0), head_part)
    head_part = FONT_LINK.sub(_font_link, head_part)
    head_part = PRECONNECT.sub("", head_part)
    head_part = head_part.rstrip() + "\n  " + HEAD + "\n"
    text = head_part + "</head>" + rest

    for old, new in FONT_REWRITES:
        text = text.replace(old, new)
    text = FONT_INTER_ONLY.sub("font-family:var(--sf-body)", text)

    # Header
    text = block("header").sub("", text)
    text = HUB_HEADER.sub("", text, count=1)
    text = re.sub(r"(<body[^>]*>)\n?", lambda m: m.group(1) + "\n  " + header_html(path) + "\n", text, count=1)

    # Footer (keep page-specific links from an old hub footer)
    extra: list[tuple[str, str]] = []
    m = HUB_FOOTER.search(text)
    if m:
        extra = re.findall(r'<a href="([^"]+)">([^<]+)</a>', m.group(1))
        text = text[: m.start()] + text[m.end():]
    old = block("footer").search(text)
    if old and not extra:
        extra = [(h, t) for h, t in re.findall(r'<a href="([^"]+)">([^<]+)</a>', old.group(0))
                 if h not in {x for x, _ in FOOTER}]
    text = block("footer").sub("", text)
    text = re.sub(r"\n?[ \t]*</body>", "\n  " + footer_html(extra) + "\n</body>", text, count=1)
    return text


CSS_FILES = ["style.css", "english/style.css", "assets/language-study.css"]


def pages() -> list[str]:
    out = []
    for p in sorted(ROOT.rglob("*.html")):
        rel = p.relative_to(ROOT).as_posix()
        if rel in EXCLUDE or rel.startswith(EXCLUDE_DIRS) or rel.startswith("."):
            continue
        out.append(rel)
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    stale = []
    for rel in pages():
        f = ROOT / rel
        before = f.read_text()
        after = apply(before, rel)
        if after != before:
            stale.append(rel)
            if not args.check:
                f.write_text(after)
    for rel in CSS_FILES:
        f = ROOT / rel
        before = f.read_text()
        after = before
        for old, new in FONT_REWRITES:
            after = after.replace(old, new)
        if after != before:
            stale.append(rel)
            if not args.check:
                f.write_text(after)
    if args.check:
        if stale:
            print("site frame is out of date:", *stale, sep="\n  ")
            return 1
        print(f"site frame OK ({len(pages())} pages)")
        return 0
    print(f"updated {len(stale)} files")
    return 0


if __name__ == "__main__":
    sys.exit(main())
