from html import escape as esc
import json
from scenes import SCENES
from art import icon


def quiz(scenes, home=False):
    questions = []
    for scene in scenes:
        for i, (prompt, answer, choices, hint) in enumerate(scene["quiz"][:1 if home else 2]):
            assert len(set(choices)) == 3 and answer in choices
            questions.append(dict(prompt=prompt, options=[scene["lines"][i][1:] for i in choices],
                                  correct=choices.index(answer), hint=hint, slug=scene["slug"],
                                  title=scene["title"]))
            if i == 0 and "english_first" in scene:
                en = scene["english_first"]
                assert 0 <= en["correct"] < len(en["choices"]) == 3
                questions[-1]["english"] = dict(prompt=en["prompt"], correct=en["correct"],
                    hint=en["hint"], options=[[ja, None, text] for ja, text in en["choices"]])
    data = esc(json.dumps(questions, ensure_ascii=False))
    def details(q):
        ko = q["options"][q["correct"]][1]
        en = q.get("english", q)
        answer = en["options"][en["correct"]][2]
        if en is not q:
            return (f'<details><summary>韓国語　{q["prompt"]}</summary><p>{ko}</p><p>{q["hint"]}</p></details>'
                    f'<details><summary>英語　{en["prompt"]}</summary><p>{answer}</p><p>{en["hint"]}</p></details>')
        return f'<details><summary>{q["prompt"]}</summary><p>{ko}<br>{answer}</p><p>{q["hint"]}</p></details>'

    fallback = "".join(details(q) for q in questions)
    return f"""<div class="drill" data-questions="{data}" id="practice">
        <div class="drilltop"><strong>{'ひとことクイズ' if home else '確認クイズ'}</strong>
        <span class="count"></span><div class="toggle" role="group" aria-label="練習する言語" hidden>
        <button data-lang="ko" aria-pressed="true">韓国語</button><button data-lang="en" aria-pressed="false">英語</button></div></div>
        <div class="challenge">{fallback}</div></div>"""


def home(template):
    cards = ""
    for i,s in enumerate(SCENES,1):
        search = esc(" ".join(" ".join(line) for line in [*s["lines"], s["extra"]]))
        cards += f"""<a class="scene" href="/lessons/{s['slug']}/" data-text="{search}">
            <div class="art" style="background:{s['color']}">{icon(s)}</div>
            <div><small>LESSON {i:02}</small><h3>{s['title']}</h3><p>{s['summary']}</p>
            <span class="go">会話を読む　→</span></div></a>"""
    return template.replace("{{CARDS}}",cards).replace("{{QUIZ}}",quiz(SCENES, True))


def phrase(lang, text):
    return f"""<div class="phrase" data-code="{lang}"><span lang="{lang}">{esc(text)}</span>
    <button hidden class="listen" aria-label="{esc(text)} を聞く">聞く</button></div>"""


def dialogue(row):
    role,ja,ko,en=row
    return f'<li><div class="ja"><small>{role}</small>{ja}</div>{phrase("ko",ko)}{phrase("en",en)}</li>'


def lesson(i,s):
    nxt=SCENES[(i+1)%len(SCENES)]
    return f"""<article class="lesson">
    <div class="lessonhead" style="background:{s['color']}"><div><div class="eyebrow">LESSON {i+1:02} / {len(SCENES):02}</div>
    <h1>{s['title']}</h1></div>{icon(s)}</div>
    <p>{s['intro']}</p>
    <div class="tools"><h2>会話を練習する</h2><div hidden class="toggle" role="group" aria-label="会話の表示切り替え">
    <button data-show="both" aria-pressed="true">両方</button><button data-show="ko" aria-pressed="false">韓国語</button>
    <button data-show="en" aria-pressed="false">英語</button><button data-show="ja" aria-pressed="false">日本語だけ</button></div></div>
    <p class="note">「日本語だけ」で答えを隠すと、一文ずつ答え合わせできます。読み上げは端末の対応状況によって異なります。</p>
    <ol class="dialogue">{''.join(map(dialogue,s['lines']))}</ol>
    <section class="explain"><h2>{s['focus']}</h2><h3>韓国語</h3><p>{s['ko']}</p><h3>英語</h3><p>{s['en']}</p></section>
    <section><h2>条件を変えて言ってみよう</h2><p>{s['swap']}</p>
    <ul class="dialogue">{dialogue(('応用',*s['extra']))}</ul></section>
    {quiz([s])}
    <div class="onward"><a href="/lessons/">一覧に戻る</a><a href="/lessons/{nxt['slug']}/">次は「{nxt['title']}」 →</a></div>
    <p class="note">例文の修正やご意見は<a href="/about/#contact">運営者へ</a>。教材更新日　2026年12月16日</p></article>"""


def publish(page,write,read,here):
    paths=["/about/", "/lessons/"]
    for file in ("talk.css","talk.js"):
        write("assets/"+file, read(here/file))
    def render(path,title,desc,body):
        html=page(path,title,desc,body)
        html=html.replace("</head>",'<link rel="stylesheet" href="/assets/talk.css"><script src="/assets/talk.js" defer></script></head>')
        write(path.lstrip("/")+"index.html",html)
    render("/", "AKT語学｜韓国語・英語・名著クイズ・AKTクイズ", "韓国語と英語の単語や会話、名著の4択クイズ、ノート写真から作る問題集。4つの分野から選んで無料で練習できます。", read(here/"language.inc"))
    render("/lessons/", "韓国語と英語の日常会話｜AKT語学", "旅先の6場面で韓国語と英語の会話を聞き比べ、表現の違いをクイズで練習。登録不要。", home(read(here/"conversation.inc")))
    for i,s in enumerate(SCENES):
        path="/lessons/"+s["slug"]+"/"
        paths.append(path)
        title = s.get("search_title", s["title"]+"｜韓国語と英語の旅行会話")
        desc = s["summary"]+"韓国語と英語の例文を聞き比べ、日本語だけを見てクイズで復習できます。登録不要・無料。音声は対応端末で利用できます。"
        render(path,title+"｜AKT語学",desc,lesson(i,s))
    render("/about/","AKT語学について｜運営者・お問い合わせ","AKT語学の教材の作り方、使い方と、表現の訂正・不具合の連絡先。",read(here/"about.inc"))
    return paths
