"""Per-service launch targets, including standalone iOS and maskable Android icons."""
import re
import json
from pathlib import Path

APPS = {
    "home": ("AKT語学", "#00695c"),
    "english": ("AKT英語", "#234fb6"),
    "korean": ("AKT韓国語", "#bd2852"),
    "meicho": ("名著クイズ", "#c2410c"),
    "quiz": ("AKTクイズ", "#6036ab"),
    "mix": ("ミックス復習", "#166b98"),
}


def links(path, html):
    app = str(path).split("/")[0]
    if app not in APPS:
        app = "home"
    base = "/" if app == "home" else f"/{app}/"
    html = re.sub(r'<link\b[^>]*rel="(?:apple-touch-icon|manifest|icon)"[^>]*>', "", html, flags=re.I)
    html = re.sub(r'<meta name="(?:apple-mobile-web-app-title|apple-mobile-web-app-capable|mobile-web-app-capable)"[^>]*>', "", html)
    tags = f"""<link rel="manifest" href="{base}manifest.webmanifest">
<link rel="apple-touch-icon" sizes="180x180" href="{base}apple-touch-icon.png?v=2">
<link rel="icon" type="image/png" sizes="192x192" href="{base}icon-192.png?v=2">
<meta name="apple-mobile-web-app-title" content="{APPS[app][0]}">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">"""
    return html.replace("</head>", tags+"\n</head>")


def publish_icons(out):
    for app, (name, theme) in APPS.items():
        base = "/" if app == "home" else f"/{app}/"
        dest = out / base.lstrip("/")
        dest.mkdir(parents=True, exist_ok=True)
        icons = []
        for size in (180, 192, 512):
            filename = "apple-touch-icon.png" if size == 180 else f"icon-{size}.png"
            (dest/filename).write_bytes((Path(__file__).parent/"install"/app/f"{size}.png").read_bytes())
            if size != 180:
                icons.append(dict(src=base+filename+"?v=2", sizes=f"{size}x{size}", type="image/png", purpose="any maskable"))
        manifest = dict(name=name, short_name=name, id=base, start_url=base, scope=base,
                        display="standalone", lang="ja", background_color="#ffffff", theme_color=theme, icons=icons)
        (dest/"manifest.webmanifest").write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+"\n")
