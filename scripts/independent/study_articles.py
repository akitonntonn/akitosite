"""Short, self-contained lessons linking readers to the corresponding practice."""
from html import escape

ARTICLES = [
    ("korean-restaurant-count", "韓国語", "韓国語で「2人です」は何と言う？ 食堂で使う人数の数え方",
     "두 명이에요 と 두 분이세요? の違いを、店員との会話で練習します。",
     """<p>食堂に2人で入って人数を聞かれたら、<b lang="ko">두 명이에요.</b>（2人です）と答えます。「2」を表す 둘 は、人を数える 명 の前では 두 に変わります。</p>
<h2>店員に人数を聞かれたら</h2><p>店員　<span lang="ko">몇 분이세요?</span>（何名様ですか？）<br>あなた　<span lang="ko">두 명이에요.</span>（2人です）</p>
<p>店員が使う 분 は相手を敬って人を数える言い方です。自分のグループの人数を答えるときは 명 が自然です。</p>
<h2>1人・2人・3人で言い換える</h2><ul><li>1人です　<span lang="ko">한 명이에요.</span></li><li>2人です　<span lang="ko">두 명이에요.</span></li><li>3人です　<span lang="ko">세 명이에요.</span></li></ul>
<details><summary>練習　友達2人とあなたで入店。どう答える？</summary><p><span lang="ko">세 명이에요.</span> 自分も含めて3人なので 세 を使います。</p></details>""", "/lessons/restaurant/", "食事の会計も韓国語で練習する"),
    ("english-borrow-lend", "英語", "borrow と lend の違いは？ 充電器を借りる場面で覚える",
     "Can I borrow と Could you lend me を使って、同じお願いを2通りの英語で言ってみましょう。",
     """<p>友達の充電器を借りたいときは <b lang="en">Can I borrow your charger?</b> と聞けます。borrow は「借りる」、lend は「貸す」。どちらを使うかは、その文の主語が何をするかで決まります。</p>
<h2>充電器はどちらに動く？</h2><p><span lang="en">Can I borrow your charger?</span> の主語は I。私が借ります。<span lang="en">Could you lend me your charger?</span> の主語は you。相手が私に貸します。どちらも充電器は相手から私の手に渡ります。</p>
<h2>返事をする側に回ってみる</h2><p>旅行先で友達にペンを貸したなら、<span lang="en">I lent her my pen.</span> と言えます。lend の過去形は lent。借りた友達を主語にすると <span lang="en">She borrowed my pen.</span> です。</p>
<details><summary>練習　「昨日、兄から傘を借りた」は borrowed と lent のどちら？</summary><p><span lang="en">I borrowed an umbrella from my brother yesterday.</span> 主語の私が受け取り、from が貸し手を示します。</p></details>""", "/english/", "英単語と例文を練習する"),
    ("habit-loop", "名著クイズ", "『習慣の力』の習慣ループとは？ 学習が続く場面を3つに分ける",
     "きっかけ、ルーチン、報酬を、夕食後にクイズを解く例に当てはめます。",
     """<p>チャールズ・デュヒッグの『習慣の力』では、繰り返す行動を「きっかけ」「ルーチン」「報酬」の流れで捉えます。自分の一日から短い場面を切り取ると、それぞれの役割を考えやすくなります。</p>
<h2>夕食後の1問を分解する</h2><ol><li>きっかけ　夕食の皿を流しに置いた。</li><li>ルーチン　スマホで昨日間違えた問題を1問解いた。</li><li>報酬　昨日は出てこなかった答えを思い出せて、達成感を得た。</li></ol>
<p>ここでの報酬は正解の表示そのものにも、覚えていたという手応えにもなりえます。自分が何を心地よいと感じたかを言葉にしてみましょう。</p>
<h2>自分の例で確認する</h2><details><summary>退屈すると動画を開き、気分が変わる。この場合のルーチンは？</summary><p>「動画を開いて見る」がルーチンです。退屈がきっかけ、気分が変わることが報酬に当たります。</p></details><p>出典　チャールズ・デュヒッグ『習慣の力』。夕食と動画の場面はAKT語学の練習例です。</p>""", "/meicho/", "名著クイズで自己啓発・習慣の問題を解く"),
    ("lecture-notes-cloze", "AKTクイズ", "講義ノートから穴埋め問題を作る方法｜板書写真を使った例",
     "板書の読み取りから、答えを一つに絞った問題の保存までを、実際に入力できる例文で紹介します。",
     """<p>板書を撮ったら、まず「あとで何を思い出せたら正解か」を一つ決めます。たとえば統計の授業で用語の意味を覚えたいなら、定義を残して用語だけを隠します。</p>
<h2>そのまま試せる入力例</h2><p>AKTクイズで「テキストから作る」を選び、次の文を講義ノート欄に入力します。</p><blockquote>データの値をすべて足し、個数で割った値を【算術平均】という。</blockquote><p>【 】で囲んだ「算術平均」が答えになります。解き方を練習したい場合は「2、4、9の算術平均は【5】である」のように、隠す対象を計算結果に変えます。</p>
<h2>板書写真から作るとき</h2><ol><li>「写真から作る」で板書を選びます。</li><li>読み取り結果を写真と照らし合わせ、数字や用語を直してから答えを【 】で囲みます。</li><li>問題を作成し、設問だけを読んで答えが決まるか確認して保存します。</li></ol>
<p>「代表値の一つは【算術平均】」では中央値も正解になりえます。「すべて足し、個数で割る」という条件を残すと、後から解いた自分も迷いません。</p>""", "/quiz/", "ノートから最初の1問を作る"),
]


def publish(page, write):
    index = "/articles/"
    cards = []
    paths = [index]
    for slug, subject, title, description, body, target, action in ARTICLES:
        path = f"{index}{slug}/"
        title = escape(title)
        section = {"韓国語":"korean", "英語":"english", "名著クイズ":"meicho", "AKTクイズ":"quiz"}[subject]
        practice = f'<a class="button" href="/{section}/">{subject}を開く →</a>'
        related = f'<p><a href="{target}">{action}</a></p>' if target != f"/{section}/" else ""

        trail = f'<nav class="crumbs" aria-label="パンくず"><ol><li><a href="/">ホーム</a></li><li><a href="{index}">学習記事</a></li><li aria-current="page">{subject}</li></ol></nav>'
        content = f'{trail}<article><h1>{title}</h1>{body}<section><h2>クイズで練習する</h2>{practice}{related}<p><a href="{index}">学習記事の一覧へ</a></p></section></article>'
        write(path.strip("/")+"/index.html", page(path, title+"｜AKT語学", description, content))
        cards.append(f'<li><h2><a href="{path}">{title}</a></h2><p>{description}</p></li>')
        paths.append(path)
    write("articles/index.html", page(index, "学習記事｜AKT語学", "韓国語、英語、名著、講義ノートの学習記事。具体例と練習問題から各分野のクイズに進めます。",
          '<h1>学習記事</h1><ul>'+''.join(cards)+'</ul>'))
    return paths
