"""Public research notes for AKT献立. One reviewed JSON document per paper."""
import json
import re
from datetime import date, datetime, timedelta, timezone
from html import escape as esc
from pathlib import Path

ROOT = Path(__file__).parent
INDEX = '/articles/'
LABEL = '健康論文を読む'


def load_notes():
    notes, days, dois = [], set(), set()
    for file in sorted((ROOT / 'kondate_research').glob('*.json')):
        item = json.loads(file.read_text(encoding='utf-8'))
        assert re.fullmatch('[a-z0-9]+(-[a-z0-9]+)*', file.stem)
        day = date.fromisoformat(item['date'])
        doi = item['source']['doi'].lower()
        assert re.fullmatch(r'10\.\d{4,9}/[-._;()/:a-z0-9]+', doi)
        assert day not in days and doi not in dois, f'Duplicate article date or DOI: {file}'
        days.add(day)
        dois.add(doi)
        for field in ('study','findings','limits','practice'):
            assert isinstance(item[field],list) and item[field] and all(s.strip() for s in item[field])
        for field in ('authors','journal','title'):
            assert item['source'][field].strip()
        if day <= datetime.now(timezone(timedelta(hours=9))).date():
            notes.append(dict(item, path=INDEX + file.stem + '/'))
    assert notes
    return sorted(notes,key=lambda item:item['date'],reverse=True)


def publish(page, write, origin):
    notes = load_notes()
    def save(path,title,description,body,kind,extra):
        crumbs = [('/', 'AKT献立'),(INDEX,LABEL)]
        if path != INDEX:
            crumbs.append((path,title))
        trail = ' <span aria-hidden="true">›</span> '.join(
            f'<a href="{href}">{esc(name)}</a>' if href!=path else f'<span aria-current="page">{esc(name)}</span>'
            for href,name in crumbs)
        data = {'@context':'https://schema.org','@graph':[
            {'@type':'BreadcrumbList','itemListElement':[
                {'@type':'ListItem','position':i,'name':name,'item':origin+href}
                for i,(href,name) in enumerate(crumbs,1)]},
            {'@type':kind,'url':origin+path,'name':title,'description':description,'inLanguage':'ja',**extra}]}
        meta = '<link rel="stylesheet" href="/assets/research.css"><script type="application/ld+json">'+json.dumps(data,ensure_ascii=False).replace('<',r'\u003c')+'</script>'
        content = f'<div class="research"><nav class="trail" aria-label="パンくず">{trail}</nav>{body}</div>'
        html = page(path,esc(title)+'｜AKT献立',esc(description),content).replace('</head>',meta+'</head>')
        if kind=='Article':
            html=html.replace('property="og:type" content="website"','property="og:type" content="article"')
        write(path.strip('/')+'/index.html',html)

    def card(n):
        return f'''<a class="paper" href="{n['path']}"><span>{esc(n['category'])}　·　<time>{n['date']}</time></span>
          <h2>{esc(n['title'])}</h2><p>{esc(n['description'])}</p><strong>解説を読む →</strong></a>'''

    cards=''.join(card(n) for n in notes)
    intro='食事・運動・習慣づくりの研究を1本ずつ読み解きます。誰を対象に何を調べたのか、結果から言えることと限界を分けて紹介します。'
    save(INDEX,'食事と運動の健康論文をわかりやすく解説',intro,
         f'''<div class="lead"><span>AKT献立　研究ノート</span><h1>暮らしに役立つ<br>健康論文を読む</h1><p>{intro}</p></div>
         {cards}<section class="extras"><h2>献立に役立つ実例</h2>
         <a href="/guide/chicken/">鶏むね肉を3日分、何g買えばいい？</a>
         <a href="/guide/eggs/">卵が残り1個。2人分の雑炊にあと何個必要？</a>
         <a href="/recipes/">卵とほうれん草で作る3品</a></section>
         <h2>記事の読み方</h2><p>各記事の末尾に原著論文へのリンクがあります。研究結果と、AKT献立が考えた実践例を分けて掲載しています。記事は一般的な情報で、個別の診断や治療を目的としたものではありません。</p>''',
         'CollectionPage',{'hasPart':[{'@type':'Article','url':origin+n['path'],'headline':n['title']} for n in notes]})
    for i,n in enumerate(notes):
        src=n['source']
        doi='https://doi.org/'+src['doi']
        sections=''
        for key,heading in [('study','誰を対象に、何を調べた？'),('findings','研究でわかったこと'),('limits','この研究だけではわからないこと'),('practice','暮らしで試すなら')]:
            sections+=f'<section id="{key}"><h2>{heading}</h2>'+''.join('<p>'+esc(p)+'</p>' for p in n[key])+'</section>'
        if n.get('example'):
            ex=n['example']
            sections+=f'''<aside class="trial"><h2>自分の「始める合図」を作る</h2>
            <p>いつもの行動と、次にすることを一つずつ書いてみましょう。</p>
            <label>いつ<input id="cue" maxlength="48" value="{esc(ex['when'])}"></label>
            <label>何をする<input id="action" maxlength="48" value="{esc(ex['action'])}"></label>
            <output for="cue action">{esc(ex['when'])}、{esc(ex['action'])}。</output>
            <small>この欄の入力は保存・送信されません。</small></aside><script src="/assets/research.js" defer></script>'''
        others=[x for x in notes if x!=n][:2]
        links=''.join(f'<a href="{x["path"]}">{esc(x["title"])}</a>' for x in others)
        body=f'''<article><span class="topic">{esc(n['category'])}</span><h1>{esc(n['title'])}</h1>
          <p class="credit">AKT献立　·　<time datetime="{n['date']}">{n['date']}</time></p>
          <div class="answer"><strong>先に結論</strong><p>{esc(n['answer'])}</p></div>
          <p>{esc(n['intro'])}</p>{sections}
          <section class="reference"><h2>今回の論文</h2><p>{esc(src['authors'])}. <cite>{esc(src['title'])}</cite>. {esc(src['journal'])}.</p>
          <a href="{esc(doi)}">原著を読む（DOI {esc(src['doi'])}）↗</a>
          <p>一般向けの解説です。治療中の方や運動・食事に制限がある方は、担当の医療者にご相談ください。</p></section></article>
          <section class="extras"><h2>続ける工夫を探す</h2>{links}<a href="/articles/">健康論文の一覧に戻る</a>
          <a href="/">家にある食材で献立を作る（無料）</a><a href="/plans/#compare">食事と筋トレをまとめて記録するProの機能を見る</a></section>'''
        save(n['path'],n['title'],n['description'],body,'Article',
             {'headline':n['title'],'datePublished':n['date'],'mainEntityOfPage':origin+n['path'],
              'author':{'@type':'Organization','name':'AKT献立','url':origin+'/'},'citation':doi})
    return [INDEX]+[n['path'] for n in notes]
