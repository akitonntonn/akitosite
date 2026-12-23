"""Build two independent Cloudflare Pages bundles. Run from scripts/independent."""
from pathlib import Path
import json
import re
import shutil
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
LANG, MEAL = "languages", "kondate"
SITE = sys.argv[1]
assert SITE in (LANG, MEAL)
STUDY = SITE == LANG
NAME = "AKT語学" if STUDY else "AKT献立"
ORIGIN = "https://aktlanguages.com" if STUDY else "https://aktkondate.com"
OUT = HERE / "dist" / SITE
if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir(parents=True)


def share_card(path, text):
    cards = {"index.html":"languages", "premium/index.html":"premium", "quiz/index.html":"quiz",
             "meicho/index.html":"meicho", "mix/index.html":"mix"}
    if path not in cards:
        return text
    image = f"{ORIGIN}/assets/share/{cards[path]}.png"
    url = ORIGIN + "/" + path.removesuffix("index.html")
    title = re.search(r"<title>(.*?)</title>", text)[1]
    desc = re.search(r'<meta name="description" content="([^"]+)"', text)[1]
    tags = []
    if 'rel="canonical"' not in text:
        tags.append(f'<link rel="canonical" href="{url}">')
    for key, value in {"og:site_name":NAME, "og:title":title, "og:description":desc, "og:type":"website",
                       "og:url":url, "og:image":image, "og:image:width":"1200", "og:image:height":"630",
                       "twitter:card":"summary_large_image", "twitter:image":image}.items():
        field = "property" if key.startswith("og:") else "name"
        prefix = f'<meta {field}="{key}"'
        if prefix in text:
            if key not in ("og:image", "og:site_name", "twitter:image"):
                continue
            text = re.sub(prefix + r"[^>]*>", "", text)
        tags.append(f'{prefix} content="{value}">')
    return text.replace("</head>", "\n".join(tags) + "\n</head>")


def write(path, text):
    if STUDY and str(path).endswith(".html"):
        from install_apps import links
        text = links(path, share_card(str(path), text))
        if str(path) in ("korean/index.html","english/index.html","meicho/index.html","quiz/index.html","mix/index.html","premium/index.html") or 'class="drill"' in text:
            scripts = '<script src="/assets/access.js"></script>'
            if str(path) == "korean/index.html":
                # Restore pending progress synchronously before the inline app reads localStorage.
                scripts += '\n<script src="/assets/haru-import.js"></script>'
            text = text.replace("<head>", "<head>" + scripts, 1)
        # No Google tag or requests until H5 approval and consent configuration.
        if str(path) in ("english/index.html","korean/index.html","meicho/index.html","mix/index.html") or 'class="drill"' in text:
            text = text.replace("</head>", '<script src="/assets/round-ads.js"></script></head>')
        assert text.count("</head>") == 1 and 'name="google-adsense-account"' not in text, path
        text = text.replace("</head>", '<meta name="google-adsense-account" content="ca-pub-7692472736078099">\n</head>')
    if STUDY and str(path).endswith(".html") and path not in ("move/index.html", "transfer/index.html", "404.html"):
        text = text.replace("</body>", '<script src="/assets/move-link.js" defer></script></body>')
    if not STUDY and (str(path).startswith("articles/") or str(path) in ("index.html", "pro/index.html", "plans/index.html", "recipes/index.html", "guide/index.html", "guide/eggs/index.html", "guide/chicken/index.html")):
        text = text.replace("</head>", '<script src="/assets/kondate-metrics.js" defer></script></head>',1)
    dest = OUT / path
    dest.parent.mkdir(exist_ok=True, parents=True)
    dest.write_text(text, encoding="utf-8")


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def copy(path, dest=None):
    target = OUT / (dest or path)
    target.parent.mkdir(exist_ok=True, parents=True)
    shutil.copyfile(ROOT / path, target)


NAV = [("/korean/", "韓国語"), ("/english/", "英語"), ("/lessons/", "日常会話"), ("/meicho/", "名著クイズ"), ("/quiz/", "AKTクイズ"), ("/premium/", "料金")] if STUDY else [("/guide/", "使い方"), ("/recipes/", "レシピ"), ("/plans/", "Proを見る")]
FOOT = [("/premium/", "プレミアム"), ("/korean/privacy", "プライバシー"), ("/korean/terms", "利用規約"), ("/korean/tokushoho", "特商法表記")] if STUDY else NAV + [("/privacy/", "プライバシー"), ("/sales/", "特商法表記")]
if STUDY:
    FOOT = [("/articles/", "学習記事")] + FOOT
if not STUDY:
    FOOT = [("/articles/", "健康論文")] + FOOT
FOOT = FOOT + [("/transfer/", "記録を引き継ぐ") if STUDY else ("https://kondate.akitosite.com/move/", "旧サイトから引き継ぐ"), ("/about/", "運営者・お問い合わせ") if STUDY else ("https://akitosite.com/about/", "運営者")]


def navigation(path, footer=False, plan=None):
    compact = STUDY and not footer and (path in ("/", "/premium/") or path.startswith("/lessons/"))
    items = FOOT if footer else NAV
    if STUDY and plan:
        items = [(f"/premium/?app={plan}" if url == "/premium/" else url, label)
                 for url, label in items]
    if compact:
        items = [(url,label) for url,label in items if url in ("/lessons/", "/premium/")]
    links = "".join('<a href="{}"{}>{}</a>'.format(url, ' aria-current="page"' if url == path else '', label)
                    for url, label in items)
    tag, css, section = ("footer", "end", "links") if footer else ("header", "top", "nav")
    icon = "語" if STUDY else "食"
    return f'''<{tag} class="sf-{css}"{' data-compact' if compact else ''}><div class="sf-in">
    <a class="sf-logo" href="/"><span aria-hidden="true">{icon}</span>{NAME}</a>
    <nav class="sf-{section}" aria-label="{'関連リンク' if footer else 'サイト内メニュー'}">{links}</nav>
    </div></{tag}>'''


def page(path, title, description, content, noindex=False, *, plan=None):
    if not STUDY and path.startswith("/recipes/") and not noindex:
        urls.append(path)
    if STUDY and (path.startswith("/lessons/") or path == "/premium/"):
        current = "料金" if path == "/premium/" else "日常会話"
        parent = ""
        if path.startswith("/lessons/") and path != "/lessons/":
            current = re.search(r"<h1>(.*?)</h1>", content).group(1)
            parent = '<li><a href="/lessons/">日常会話</a></li>'
        content = (f'<nav class="crumbs" aria-label="パンくず"><ol><li><a href="/">ホーム</a></li>'
                   f'{parent}<li aria-current="page">{current}</li></ol></nav>' + content)
    image = "/assets/share/languages.png" if STUDY else "/og.png"
    robots = '<meta name="robots" content="noindex">' if noindex else ""
    return f'''<!doctype html>
<html lang="ja"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title><meta name="description" content="{description}">
<link rel="canonical" href="{ORIGIN}{path}">{robots}
<meta property="og:title" content="{title}"><meta property="og:description" content="{description}">
<meta property="og:type" content="website"><meta property="og:url" content="{ORIGIN}{path}">
<meta property="og:image" content="{ORIGIN}{image}">
<link rel="icon" href="/assets/favicon.svg"><link rel="stylesheet" href="/assets/site-frame.css">
<link rel="stylesheet" href="/assets/guide.css">
</head><body>{navigation(path, plan=plan)}<main>{content}</main>{navigation(path, True, plan=plan)}</body></html>'''


STUDY_AREAS = {"korean":"韓国語", "english":"英語", "meicho":"名著クイズ", "quiz":"AKTクイズ", "mix":"ミックス復習"}


def study_footer(area):
    subjects = "".join(f'<a href="/{slug}/">{name}</a>' for slug, name in STUDY_AREAS.items() if slug != area)
    return (read(HERE/"study-footer.inc").replace("{{SUBJECTS}}", subjects)
            .replace("{{PLAN}}", "max" if area == "mix" else area)
            .replace("{{PLAN_ID}}", 'id="bookPlans" ' if area == "meicho" else ""))


def app_html(src, path):
    html = read(src).replace("https://akitosite.com/", ORIGIN + "/")
    area = src.split("/")[0]
    learning = STUDY and area in STUDY_AREAS and src == f"{area}/index.html"
    for block in ("header", "footer"):
        html, count = re.subn(rf"<!-- site-frame:{block} -->.*?<!-- /site-frame:{block} -->",
                              "" if learning else navigation(path, block == "footer"), html, flags=re.S)
        assert count == 1, src
    # Never load third-party ads on screens with personal inputs.
    html = re.sub(r'^<(?:meta name="google-adsense-account"|script async src="https://pagead2\.|script src="advertising.js").*\n', "", html, flags=re.M)
    if STUDY:
        html = html.replace('href="../english/premium"', 'href="/english/premium"')
        html = html.replace("AKITO SAKAI | Creative Hub", "AKT語学")
        if src in ("korean/index.html", "english/index.html"):
            lang = "韓国語" if src.startswith("korean") else "英語"
            help_text = f'<noscript><p>単語クイズにはJavaScriptが必要です。<a href="/lessons/">場面別会話</a>では{lang}の例文と日本語の解説をそのまま読めます。</p></noscript>'
            html = html.replace('<!-- /site-frame:header -->','<!-- /site-frame:header -->'+help_text)
        if learning:
            html = html.replace("</head>", '<link rel="stylesheet" href="/assets/study-footer.css"></head>')
        if src == "korean/index.html":
            # Move the two large home links into the same footer as the site menu.
            html, count = re.subn(r'<div style="[^"]*"><a class="btn alt" href="/premium/\?app=korean">[^<]+</a><a class="btn alt" href="/mix/">ミックス復習</a></div>', '', html)
            assert count == 1, src
            # Keep a single, in-flow footer below the progress note, including the legal links.
            html, count = re.subn(r'<nav class="legal" id="legal" hidden>.*?</nav>',
                                  study_footer(area), html, flags=re.S)
            assert count == 1, src
        if src == "mix/index.html":
            html, count = re.subn(r'<footer class="mix-links">.*?</footer>', study_footer(area), html, flags=re.S)
            assert count == 1, src
        if src == "meicho/index.html":
            html = html.replace('<div class="right"><a class="back" href="/">← Hub</a></div>', '')
            html, count = re.subn(r'<p><a [^>]+href="/mix/">[^<]+</a></p>\s*<a [^>]+id="bookPlans"[^>]+>[^<]+</a>', '', html)
            assert count == 1, src
            # The inline membership script updates bookPlans at startup.
            html = html.replace('</div>\n<div class="toast" id="toast">', study_footer(area)+'</div>\n<div class="toast" id="toast">')
            html = html.replace('max?"MAXの契約管理 →":active?"名著クイズの契約管理 →":"名著クイズのプレミアムを見る →"', 'max?"MAXの契約管理":"料金・契約管理"')
        if src == "english/index.html":
            html = html.replace('<script src="membership.js" defer></script>', '')
            html, count = re.subn(r'<footer class="study-footer">\s*(<p class="save-note">.*?</p>).*?</footer>',
                                  lambda m: m[1]+study_footer(area), html, flags=re.S)
            assert count == 1, src
        if src in ("korean/privacy.html","korean/terms.html","korean/tokushoho.html"):
            for slug in ("privacy", "terms", "tokushoho"):
                html = html.replace(f'href="{slug}.html"', f'href="/korean/{slug}"')
            html = html.replace('最終更新日：2026年12月11日','最終更新日：2026年12月16日')
            html = html.replace('</h1>', '</h1><p>基本機能は無料です。有料プランはサービス別の個別契約と全4サービスを含むMAXから選べます。<a href="/premium/">料金と受付状況</a></p>',1)
            html = html.replace('Ten a Day のプレミアムに戻る','料金と契約管理').replace('href="/english/premium"', 'href="/premium/"')
            html = html.replace("英語学習「Ten a Day」・韓国語学習「하루 열 단어」の共通プレミアム","韓国語・英語・名著クイズ・AKTクイズの各プレミアムおよび全4サービスを含むMAX")
            html = html.replace("プレミアム月額プラン","個別プラン（1サービスにつき）<br>月額プラン").replace("プレミアム年額プラン：3,800円（税込）／年","年額プラン：3,800円（税込）／年<br>MAX（全4サービス）<br>月額1,280円（税込）／月、年額9,800円（税込）／年")
            html = html.replace("英語版の「プレミアム」画面、または韓国語版の「称号・実績」画面のプレミアム欄にある「プランの変更・解約・お支払い方法」","契約したサービスのプレミアム画面にある「支払い方法・解約」")
        if src == "korean/index.html":
            html = re.sub(r'let adLoaded = false;.*?\n}\nconst esc =', 'function updateAds() {}\nconst esc =', html, flags=re.S)
            html = re.sub(r'^  .*?id="goPrem(?:Mix)?".*\n', '', html, flags=re.M)
            html = re.sub(r'function premHTML\(\)\{.*?\n\}\nfunction meHTML',
                          'function premHTML(){ return ""; }\nfunction meHTML', html, flags=re.S)
            html = html.replace('上級の${lockedCount()}件とAIの追加はプレミアムで','学習済みの言葉を復習しましょう')
            html = html.replace("新しい言葉と学習済みのシャッフル復習が、終えるまで続きます","韓国語の単語と<span class='phrase'>フレーズを練習しよう。</span>")
        if src == "korean/privacy.html":
            html = re.sub(r'<li><b>AIによる単語追加</b>.*?</li>', '', html).replace('AI（Anthropic）、','')
            html = html.replace("および両アプリのミックス復習", "、ミックス復習、場面別会話、名著クイズ道場およびAKTクイズ")
            html = html.replace("本サービスの無料版では、第三者配信の広告サービス「Google AdSense」を利用しています。", "無料クイズでは不正解時にスキップできる自社広告を表示します。自社広告に回答の外部送信はありません。現在、Google の広告を配信していません。今後 Google AdSense を導入する場合の情報の取り扱いは以下のとおりです。")
            html = html.replace("プレミアム会員には広告を表示しません。","プレミアム契約中のサービスでは広告を表示しません。")
            html = html.replace("Stripe の顧客IDに署名を付けたもの","サービス名、契約IDおよび本人確認用のランダムな文字列")
            html = html.replace("確認のときに当方のサーバーへ送信します。","確認のときに当方のサーバーへ送信します。支払い確認には、決済情報から生成した照合用のハッシュを保存します。")
            html = html.replace("<p></p>","")
            html = html.replace("<li><b>音声入力", "<li><b>音声の再生</b>：場面別会話の読み上げには端末・ブラウザの合成音声を使います。音声の種類によっては、読み上げる例文が音声サービスに送られることがあります。</li>\n<li><b>音声入力")
            html = html.replace("各事業者に、必要な範囲で情報が送られます。","各事業者に、該当する機能の利用時に必要な範囲で情報が送られる場合があります。")
            html = html.replace('</main>', '<h2>名著クイズとAKTクイズ</h2><p>ミックス復習では、選んだ分野の学習記録と次の復習日を各サービスの保存領域に書き込みます。名著クイズの学習記録はブラウザに保存します。AKTクイズの問題集や学習記録もお使いのブラウザに保存します。写真の文字認識は端末内で行い、写真やノートの本文をサーバーに送りません。編集中の写真や入力内容はこのブラウザに下書きとして保存し、AKTクイズのホームから削除できます。「答えを隠す」で作った問題では保存後も写真を端末内に残します。不要な問題集はメニューから削除できます。サイトデータを消すと記録も消えます。</p><p>旧サイトからの引き継ぎは本人の操作時だけ、同じブラウザのタブ間で学習記録と設定をコピーします。会員キーは対象外です。引き継ぎデータはサーバーに送りません。</p></main>')
    else:
        html = html.replace("/kondate/", "/").replace("家にある・余っている食材（、で区切る）", "家にある食材（読点で区切る）").replace("サンプル値です。自分の値に変えてください","初期値を変更できます")
        html = html.replace('体調と減量に合わせて、今日食べるものを決める', '食材と人数から、今日の献立を決める')
        # Keep search, social previews and the WebApplication description in sync.
        title = "食材と人数から3日分の献立と買い物リストを自動作成｜AKT献立"
        desc = "冷蔵庫にある食材と人数を入力して、3日分の献立と買い物リストを無料で作成。レシピや食材費、1人分の栄養の目安も確認できます。登録不要です。"
        original = re.search(r'<meta name="description" content="([^"]+)"', html)[1]
        html = html.replace(original, desc)
        html = re.sub(r'<title>[^<]*</title>', f'<title>{title}</title>', html, count=1)
        for key, value in (("title", title), ("description", desc), ("site_name", NAME)):
            html = re.sub(fr'<meta property="og:{key}" content="[^"]*">',
                          f'<meta property="og:{key}" content="{value}">', html, count=1)
        html = html.replace('</head>', '<style>.top.band{padding-bottom:24px}.kp-intro{padding:clamp(12px,2vw,20px) max(5vw,16px)}.kp-intro .kp-banner{margin:0}.kp-intro + .grid2{margin-top:0}@media(max-width:460px){.row:has(#date){grid-template-columns:1fr} .top p{font-size:14px}}</style></head>')
        html = html.replace('<div class="wrap"><a class="back" href="/">← トップへ</a></div>', '')
    return html


copy("assets/favicon.svg")
frame = read("assets/site-frame.css")
frame += "\n.sf-top .sf-logo, .sf-end .sf-logo {font-weight:700;font-family:var(--sf-body)} .sf-nav a{font-size:.85rem}\n"
frame += ":root{--sf-dark:#112d39;--sf-accent:#80e1c7}" if STUDY else ":root{--sf-dark:#123c2a;--sf-accent:#ffdc70}"
if STUDY:
    frame += """
    @media(max-width:680px){
      .sf-top .sf-in{display:block;padding:3px 0 5px}
      .sf-top .sf-logo{min-height:38px}
      .sf-top .sf-logo span{height:26px;width:26px}
      .sf-top .sf-nav{justify-content:space-between;gap:3px;flex-wrap:nowrap}
      .sf-top .sf-nav a{font-size:clamp(.64rem,3.00vw,.84rem);min-height:36px;white-space:nowrap}
    }
    @media(max-width:420px){
      .sf-top .sf-in{width:calc(100% - 24px);gap:6px}
      .sf-top .sf-logo{font-size:.88rem;gap:6px}

    }
    """
    frame += """
    .crumbs ol{list-style:none;display:flex;align-items:center;flex-wrap:wrap;padding:0;margin:0;font-size:.87rem;line-height:1.6}
    .crumbs li{display:flex;align-items:center;color:#50616a;min-height:42px}
    .crumbs li+li:before{content:"›";margin:0 .65em;color:#63777e}
    .crumbs a{display:inline-flex;align-items:center;min-height:42px;color:#076757;text-underline-offset:3px}
    .sf-top[data-compact] .sf-in{display:flex;align-items:center;justify-content:space-between;padding-block:7px}
    .sf-top[data-compact] .sf-nav{width:auto;gap:0}
    .sf-top[data-compact] .sf-nav a{font-size:.9rem;min-height:42px;padding:0 10px}
    .sf-top[data-compact] .sf-nav a+a:before{content:"";border-left:1px solid #8ea5ac;margin-right:20px;height:1em}
    """
write("assets/site-frame.css", frame if STUDY else frame + "\n" + read(HERE / "promo.css"))
copy(HERE / "guide.css", "assets/guide.css")
if STUDY:
    urls = ["/", "/korean/", "/english/", "/meicho/", "/quiz/", "/premium/", "/mix/"]
    paid = HERE/"premium"
    copy(paid/"access.js","assets/access.js")
    copy("assets/haru-import.js")
    for file in ("page.js","style.css"):
        copy(paid/file, "premium/"+file)
    pricing=page("/premium/","プレミアムの料金と契約管理｜AKT語学","全4分野のミックス復習が使えるMAXは月額1,280円・年額9,800円。個別プランは月額480円・年額3,800円（すべて税込）。",read(paid/"page.inc"))
    write("premium/index.html",pricing.replace("</head>",'<meta name="referrer" content="no-referrer"><link rel="stylesheet" href="/premium/style.css"><script defer src="/premium/page.js"></script></head>'))
    write("_redirects","/english/premium /premium/?app=english 302\n")
    for asset in (HERE/"social").glob("*.png"):
        copy(asset, "assets/share/" + asset.name)
    copy(HERE/"social/meicho.png", "meicho/og.png")
    from install_apps import publish_icons
    publish_icons(OUT)
    books = app_html("meicho/index.html", "/meicho/").replace("← Hub", "← AKT語学")
    books = books.replace("を、思い出す練習（クイズ）でインストール。正解した名著は間隔をあけて自動で再出題され、忘れる前に復習する「分散学習」で、読まなくても中身が定着します。", "を4択で練習できます。初めての本は要点を読んでからクイズに挑戦。正解した本も日を空けて復習できます。")
    books = books.replace("旧サイトで保存したファイルを選び", '<a href="https://akitosite.com/meicho/records.html" style="color:inherit">旧サイトで記録を保存</a>してからファイルを選び')
    copy("meicho/import.js")
    write("meicho/index.html", books)
    # Keep the source order: book progress is keyed by the original numeric index.
    book_data = books.split("var BOOKS=",1)[1].split("\n];",1)[0]
    assert book_data.count("{t:") == 1000
    write("mix/books.js", "const MIX_BOOKS="+book_data+"\n];\n")
    for slug in ("korean","english"):
        source=read("english/study.js" if slug=="english" else "korean/index.html")
        state=source.split("const freshState = ",1)[1].split(";",1)[0]
        write(f"mix/{slug}-state.js",f"const new_{slug} = {state};\n")
    quiz = HERE / "quiz"
    for asset in quiz.rglob("*"):
        if asset.is_file() and asset.suffix in {".js", ".css", ".svg", ".txt", ".gz"}:
            copy(asset, "quiz/" + asset.relative_to(quiz).as_posix())
    copy(HERE/"study-footer.css", "assets/study-footer.css")
    write("quiz/index.html", read(quiz/"page.inc").replace("{{SYMBOLS}}", read(quiz/"symbols.inc")).replace("{{FOOTER}}", study_footer("quiz")))
    copy("ads.txt")
    copy(HERE / "round-ads.js", "assets/round-ads.js")
    from lessons import publish
    urls += publish(page, write, read, HERE)
    from study_articles import publish as publish_articles
    urls += publish_articles(page, write)
    copy("assets/language-study.css")
    copy("assets/book-store.js")
    for folder in ("english", "korean", "mix"):
        for src in sorted((ROOT / folder).iterdir()):
            dest = src.relative_to(ROOT)
            if src.name in ("premium.js","premium.html","membership.js"):
                continue
            if src.suffix == ".html":
                path = "/" + str(dest).replace("index.html", "").removesuffix(".html")
                html=app_html(str(dest),path)
                if folder=="mix":
                    html=re.sub(r'^.*https://fonts\.(?:googleapis|gstatic)\.com.*\n', '',html,flags=re.M)
                write(dest,html)
            elif src.name == "study.js":
                text = read(src).replace('<a href="premium.html">プレミアム</a>', '')
                text = re.sub(r'<div class="banner"><span>[^<]+</span><a [^>]+href="../mix/"[^>]*>開く</a></div>', '', text)
                write(dest, text)
            elif src.name != "advertising.js" and src.suffix in (".js", ".json", ".png", ".css"):
                copy(dest)
    # Only expose the language application's API on this project.
    api = read("functions/api/korean/[action].js").replace('self.hostname === "akitosite.com"', 'self.protocol === "https:"')
    write("_worker.js", read(HERE / "invoice-payment.js") + "\n" + api + "\n" + read(paid / "api.js") + "\n" + read(paid / "events.js") + "\n" + read(HERE / "routes.inc"))
    write("_routes.json", json.dumps({"version": 1, "include": ["/api/korean/*","/api/plans/*"], "exclude": []}))
else:
    from meal_guides import GUIDES, shopping_article
    from kondate_articles import publish as publish_research
    urls = ["/", "/guide/", "/plans/"]
    urls += publish_research(page, write, ORIGIN)
    for asset in ("research.css", "research.js"):
        copy(HERE / asset, "assets/" + asset)
    copy(HERE / "kondate-metrics.js", "assets/kondate-metrics.js")
    tips = '<section class="band wrap"><h2>健康論文を読む</h2><p><a href="/articles/">食事・運動・習慣づくりの研究をやさしく解説 →</a></p></section>'
    tips += '<section class="band wrap"><h2>買い物前の早見表</h2>'
    for slug, (title, description, article) in GUIDES.items():
        path = f"/guide/{slug}/"
        urls.append(path)
        tips += f'<p><a href="{path}">{title} →</a></p>'
        body = shopping_article(slug, article)
        body += '<p><a class="button" href="/">家にある食材で献立を作る →</a></p><p><a href="/plans/#compare">在庫を保存して次回も使うなら、Proと無料版を比較</a></p>'
        write(path.strip("/")+"/index.html",page(path,title+"｜AKT献立",description,body))
    tips += '</section>'
    write("sales/index.html", page("/sales/", "特定商取引法に基づく表記｜AKT献立 Pro", "月額料金、支払い、解約方法と連絡先", read(HERE / "sales.inc")))
    write("plans/index.html", page("/plans/", "AKT献立 Pro｜無料版との違い・料金と機能", "月額480円（税込）で、食事・体重・筋トレ・冷蔵庫の在庫をまとめて管理。MacとiPhoneで記録を同期できます。無料版との違いを確認して申し込めます。", read(HERE / "plans.inc")))

    def promotion(label, anchor=""):
        return f'<a class="kp-link" href="/plans/{anchor}"><span>{label}</span></a>'

    def insert_after(html, marker, content):
        assert html.count(marker) == 1, marker
        return html.replace(marker, marker + content)

    copy("ads.txt")
    write("pro/index.html", read(HERE / "pro/index.html"))
    for name in ("account.js", "rotation.js", "habit.js", "form-guide.js", "diary.js", "dishes.js", "chains.js", "composition.js", "foods.js", "phase.js", "sync.js", "backup.js"):
        copy(HERE / "pro" / name, "pro/" + name)
    write("_worker.js", read(HERE / "invoice-payment.js") + "\n" + read(HERE / "pro/state-contract.mjs") + "\n" + read(HERE / "billing.js") + "\n" + read(HERE / "subscriptions.js") + "\n" + read(HERE / "credentials.js") + "\n" + read(HERE / "recovery.js") + "\n" + read(HERE / "kondate-counter.js") + "\n" + read(HERE / "pro-api.js"))
    write("_routes.json", json.dumps({"version":1,"include":["/pro/api/*"],"exclude":[]}))
    write("recipes/index.html", page("/recipes/", "卵とほうれん草の献立3選｜AKT献立", "雑炊、混ぜごはん、豆腐の卵とじを1人分の材料で作ります。", read(HERE / "recipes.inc") + tips + promotion("在庫の計算を試す", "#stock") + read(HERE / "ads.inc")))
    html = app_html("kondate/index.html", "/").replace("</head>", '<meta name="google-adsense-account" content="ca-pub-7692472736078099"></head>')
    html = insert_after(html, "<main>", """
    <div class="wrap kp-intro">
    <a class="kp-banner" href="/plans/"><span><strong>食事と筋トレをまとめて記録</strong>
    <small class="kp-price"><span>AKT献立 Pro</span><span>月額480円（税込）</span><span>毎月自動更新</span></small></span><b>Proの詳細・申込み →</b></a></div>""")
    html = insert_after(html, '<p class="locked" id="lockNote" hidden></p>',
                        promotion("食べた量を目標と比べる"))
    html = insert_after(html, '<div class="shop" id="shop"></div>',
                        promotion("在庫を保存して次回も使う｜Proの無料デモ", "#stock"))
    html = insert_after(html, '<div class="hist" id="hist"></div>',
                        promotion("MacとiPhoneで記録を同期", "#compare"))
    html = insert_after(html, "<main>", """<aside class="wrap" id="domain-move" hidden>
    <a href="/move/">無料版の記録を新サイトへコピー</a> · <a href="https://aktkondate.com/">新サイトを開く</a></aside>
    <script>if(["https://kondate.akitosite.com","https://akt-kondate.pages.dev"].includes(location.origin))document.getElementById("domain-move").hidden=false;</script>""")
    write("index.html", html.replace("</main>", '<section class="band wrap"><h2>献立のヒント</h2><p><a href="/recipes/">卵とほうれん草の献立3選 →</a></p></section>' + tips + '</main>'))
    for f in ("icon-192.png", "icon-512.png", "apple-touch-icon.png", "og.png"):
        copy("kondate/" + f, f)
    write("manifest.webmanifest", read("kondate/manifest.webmanifest").replace("/kondate/", "/"))
    copy(HERE / "offline.js", "sw.js")
    write("guide/index.html", page("/guide/", "冷蔵庫の食材から人数分の献立と買い物リストを作る方法｜AKT献立", "卵とほうれん草を使った2人分の雑炊を例に、食材の入力から買い物リストのコピーまでを紹介。残量を引いて買い足す量を計算する無料デモも試せます。", read(HERE / "meal.inc") + tips + promotion("食事記録と同期の機能を比較", "#compare") + read(HERE / "ads.inc")))
    write("privacy/index.html", page("/privacy/", "プライバシーポリシー｜AKT献立", "AKT献立の記録の保存と削除について。", read(HERE / "privacy.inc")))
    write("_redirects", "/kondate/ / 301\n")
transfer = read(HERE / "receive.inc")
if not STUDY:
    transfer = transfer.replace('id="back" href="https://akitosite.com/transfer/', 'id="back" href="https://kondate.akitosite.com/move/')
if STUDY:
    transfer = transfer.replace('<p id="status"', '<p>名著クイズは<a href="/meicho/#import">専用の引き継ぎ画面</a>から取り込めます。</p><p><a href="https://akitosite.com/english/premium.html">旧サイトの契約を確認・解約する</a></p><p id="status"')
    transfer = transfer.replace('<p><a href="/">', '<p><a href="https://akt-languages.pages.dev/move/">無料URL（pages.dev）で使っていた記録を引き継ぐ</a></p>\n<p><a href="/">')
write("transfer/index.html", page("/transfer/", "記録の引き継ぎ｜" + NAME, "以前のブラウザの記録を引き継ぎます。",
      transfer.replace("{{SITE}}", SITE).replace("{{NAME}}", NAME), True))
if not STUDY:
    move = read(HERE / "move.inc").replace("{{NAME}}", NAME).replace("{{SITE}}", SITE)
    move = move.replace("akt-kondate.pages.dev", "kondate.akitosite.com").replace("無料URL", "旧URL")
    move = move.replace("これまで kondate.akitosite.com", 'これまで <span id="previous-host">kondate.akitosite.com</span>').replace('<a href="https://kondate.akitosite.com/', '<a id="previous-home" href="https://kondate.akitosite.com/')
    write("move/index.html", page("/move/", "無料版の記録を引き継ぐ｜" + NAME, "元の記録を残して新しいURLへコピーします。", move, True))
    write("assets/move.js", read(HERE / "move.js"))
    write("assets/receive.js", read(HERE / "receive.js"))
else:
    receiver = read(HERE / "receive.js")
    shared = receiver[receiver.index("  function receive(event)"):]
    write("assets/receive.js", read(HERE / "language-transfer.inc") + shared)
    copy(HERE / "move.js", "assets/move.js")
    write("assets/move-link.js", f"""if (location.origin === "https://akt-{SITE}.pages.dev") {{
      const notice = document.createElement("aside");
      notice.style.cssText = "background:#fff7d6;color:#202b33;text-align:center;padding:12px;font:600 14px/1.6 sans-serif";
      notice.innerHTML = '<a style="color:inherit;text-decoration:underline" href="/move/">新しいURL（akt{SITE}.com）に記録を引き継ぐ</a>';
      document.body.prepend(notice);
    }}""")
    write("move/index.html", page("/move/", "無料URLの記録を引き継ぐ｜" + NAME, "このブラウザの記録を新しいURLにコピーします。",
          read(HERE / "move.inc").replace("{{SITE}}", SITE).replace("{{NAME}}", NAME), True))
write("404.html", page("/404", "ページが見つかりません｜" + NAME, "", '<h1>ページが見つかりません</h1><a href="/">トップに戻る</a>', True))
write("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      + "".join(f"  <url><loc>{ORIGIN}{url}</loc></url>\n" for url in urls) + "</urlset>\n")
# Public site ownership proofs for the two Appmikke listings.
write(".well-known/appmikke-verification.txt", {
    MEAL: "e2581a56bd797de3271fbba547fabddcf7ec6a56bd2c7f21259c326de7da3077",
    LANG: "74f227ffa3e6873ba5982845cb699d9ffcba7008c1e1fa330958f0d3c84d804a",
}[SITE])
write("robots.txt", f"User-agent: *\nAllow: /\nSitemap: {ORIGIN}/sitemap.xml\n")
write("_headers", """/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
/transfer/*
  Cache-Control: no-store
  Content-Security-Policy: default-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
""")
if STUDY:
    headers = read(OUT / "_headers")
    write("_headers", headers + "/move/*" + headers.split("/transfer/*", 1)[1] + """
/premium/*
  Cache-Control: private, no-store
  Referrer-Policy: no-referrer
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'
/mix/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'
/quiz/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'
""")
if not STUDY:
    write("_headers", read(OUT / "_headers") + """
/pro/*
  Cache-Control: private, no-store
  X-Robots-Tag: noindex
  Referrer-Policy: no-referrer
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'
""")
print(f"{NAME}: {OUT}")
