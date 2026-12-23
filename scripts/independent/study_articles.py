"""Short, self-contained lessons linking readers to the corresponding practice."""
from html import escape

ARTICLES = [
    ("recall-after-correct", "韓国語", "一度正解した単語、復習から外していい？ 1週間後の記憶を調べた実験",
     "単語カードで一度言えたら、次は読み直す？ もう一度答える？ 大学生の実験を読み解き、韓国語の「傘」で試してみましょう。",
     """<p>ホテルを出ようとしたら雨。フロントで傘を借りたいのに、韓国語で「傘」が出てきません。昨日は単語カードを見て言えたのに、どうしてでしょう。</p>
<p>まずは一枚だけ。<b>傘は <span lang="ko">우산</span>（ウサン）</b>です。<span lang="ko">우산을 빌릴 수 있을까요?</span>（傘を借りられますか？）と声に出したら、この段落が見えなくなるまでスクロールしてください。</p>
<h2>一度言えたカードをどうする？</h2>
<p>次の周回で、正解したカードをどう扱いますか？</p>
<ol><li>表と裏を並べて、もう一度読む。</li><li>表だけを見て、裏の言葉を答える。</li><li>どちらもせず、束から外す。</li></ol>
<p>1週間後に単語を思い出すのが目標なら、今回の研究で成績が高かったのは<b>②のように、正解した後も答える機会を残す方法</b>でした。答えを隠すと、手がかりだけで言葉を取り出す練習になります。心理学では、こうして記憶から取り出すことを「検索」と呼びます。</p>
<h2>大学生が覚えた40組の単語</h2>
<p>2008年にカーピックとローディガーが発表した実験では、大学生がスワヒリ語と英語の単語を40組学びました。ペアを見て覚える時間と、スワヒリ語を見て英単語を答えるテストを交互に繰り返しました。</p>
<p>最初は全員が同じように学びます。違うのは、初めて正解した単語をその後も見直すか、テストに出すかです。4グループの1週間後の平均正答率を、論文の図2に沿って見てみましょう。</p>
<ul><li>見直しもテストも続ける　<b>約80％</b></li><li>テストだけ続ける　<b>約80％</b></li><li>見直しだけ続ける　<b>36％</b></li><li>両方から外す　<b>33％</b></li></ul>
<p>学習当日には、どのグループでも、ほぼ全員が40組すべてに一度は正解しました。ところが、1週間後に差がつきました。「今日、一度言えた」という記録だけでは、来週どれだけ言えるかを判断しにくいのです。</p>
<h2>読み直しても意味がないの？</h2>
<p>この実験で調べたのは、すでに一度正解した単語の扱いです。最初に意味を確かめる時間は全員にありました。グループによって練習量も違います。同じ時間で何語覚えられるか、会話ですぐ使えるか、何日空けるのが最適かまでは分かりません。</p>
<h2>さっきのホテルに戻ってみよう</h2>
<p>ここからはAKT語学の練習案です。フロントで借りたいものは「傘」。上に戻らず、韓国語で言えますか？ 言ってから下の答えを開いてください。</p>
<details><summary>答えと、ひと言で頼む例を見る</summary><p>正解は <b lang="ko">우산</b>。<span lang="ko">우산</span> は傘、<span lang="ko">빌리다</span> は借りるという意味です。<span lang="ko">우산을 빌릴 수 있을까요?</span> で「傘を借りられますか？」。単語は出たけれど文で止まったら、次のカードの表には「フロントで傘を借りたい」と書きましょう。</p></details>
<p>今夜は、正解した中から一枚だけ残し、別の問題を解いてからもう一度答えてみてください。明日は答えを見る前に言えたかを記録します。一枚という数も、今夜と明日という間隔も、試しやすくするための提案です。</p>
<h2>本や講義の復習にも、一問だけ残す</h2>
<p><a href="/meicho/">名著クイズ</a>なら『習慣の力』の「きっかけ・ルーチン・報酬」を使います。「歯磨きが終わったら単語を一つ言う。言えたらカレンダーに丸をつける」。ここでルーチンは何でしょう？</p>
<p>答えは「単語を一つ言う」。歯磨きの終了が合図で、その後に繰り返す行動がルーチンです。</p>
<p><a href="/quiz/">講義ノートのクイズ</a>なら「2、3、10の中央値は？ 理由もひと言」と書きます。答えは3。小さい順に並べたとき、真ん中にあるからです。翌日は数字を変えて、理由まで説明できるか試しましょう。</p>
<p>出典　Jeffrey D. Karpicke &amp; Henry L. Roediger III（2008）<a href="https://doi.org/10.1126/science.1152408" lang="en">The Critical Importance of Retrieval for Learning</a>, Science, 319, 966–968（表1・図1・図2）。<a href="https://www.marshall.edu/wp-content/uploads/sites/38/2012/06/Retrieval-and-Learning.pdf">原論文を読む（PDF）</a></p>""",
     "/articles/lecture-notes-cloze/", "講義ノートを穴埋め問題にする方法を読む"),
    ("english-speaking-practice", "英語", "英語を勉強しても話せないのはなぜ？ 知っている単語で始める3分練習",
     "「道が分かりません」を英語で言えますか？ 読めば分かるのに会話で詰まる理由を探り、駅までの道を尋ねる場面で、見ずに話す練習をします。",
     """<p>旅行先で地図を見ても、駅までの道が分かりません。通りかかった人が立ち止まってくれました。最初のひと言を、英語で声に出してみてください。</p>
<p>「道って road？ way？」「分かりませんは I don't know でいい？」と考えているうちに、言葉が止まったかもしれません。こんなときは、相手に何をしてほしいかを考えてみましょう。駅の場所を教えてほしいなら、こう聞けます。</p>
<p><b lang="en">Excuse me. Where’s the station?</b><br>すみません。駅はどこですか？</p>
<p>この文を読んで「それなら知ってた」と思った人には、知っている表現を必要な場面で思い出す練習がおすすめです。</p>
<h2>どこで言葉が止まりますか？</h2>
<p>英文を読むときは、最初の単語も語順も目の前にあります。会話では、伝える内容を決め、言葉を選び、順番に並べて発音するところまで自分で進めます。どの段階で困るかによって、今日の練習を選べます。</p>
<ul><li><b>読んでも意味が分からない。</b> まず <span lang="en">Where’s …?</span> と「…はどこですか？」をセットで覚え、探している場所を一つ入れます。</li>
<li><b>読めば分かるのに、文を隠すと出てこない。</b> 「駅を探している」という場面だけを手がかりに、最初の一語を思い出します。詰まったら <span lang="en">Where’s</span> だけ見て、残りを言いましょう。</li>
<li><b>質問はできても、返事が来ると止まる。</b> 聞き返すひと言を用意します。<span lang="en">Could you say that again?</span>（もう一度言ってもらえますか？）も会話を続ける立派な一手です。</li></ul>
<h2>「道が分かりません」は状況で言い分ける</h2>
<p>自分が道に迷ったなら <b lang="en">I’m lost.</b> が使えます。逆に、誰かに道を聞かれて自分も分からないときは <b lang="en">Sorry, I don’t know the way.</b>（すみません、道が分かりません）。同じ日本語でも、誰が困っているかで意味が変わります。</p>
<p>今回は自分が道に迷った場面です。相手の返事まで含めて、一度読んでみましょう。</p>
<p><b>あなた</b>　<span lang="en">Excuse me. I’m lost. How do I get to the station?</span><br>すみません。道に迷いました。駅にはどう行けばいいですか？</p>
<p><b>相手</b>　<span lang="en">Go straight and turn left at the bank.</span><br>まっすぐ進んで、銀行のところで左に曲がってください。</p>
<p><b>あなた</b>　<span lang="en">Left at the bank?</span><br>銀行のところで左ですね？</p>
<p>最後のひと言は、聞き取れた部分を使って方向を確認しています。長い返事を組み立てるのが難しいときにも使える方法です。</p>
<h2>タイマーを3分にセットして、同じ場面を3回</h2>
<ol><li><b>最初の1分は、見ながら。</b> 上の会話を一人二役で読みます。長ければ最初の質問は <span lang="en">Where’s the station?</span> に替えてください。</li>
<li><b>次の1分は、隠して。</b> 「駅に行きたい」「銀行で左」の二つだけメモして、英文が見えないところまでスクロール。声に出して、困った部分だけ見直します。</li>
<li><b>最後の1分は、相手の返事を変えて。</b> 今度は「郵便局で右」と言われました。あなたから道を尋ね、その返事を聞いたつもりで、曲がる方向と目印を確認してください。</li></ol>
<details><summary>声に出したら、3回目の会話例を見る</summary><p lang="en">Excuse me. How do I get to the station?<br>Turn right at the post office.<br>Right at the post office?</p><p>「右ですね？」だけなら <span lang="en">Right?</span> は「合っていますか？」にも聞こえます。<span lang="en">Turn right?</span> と動作を添えると、右折の確認だと伝わりやすくなります。</p></details>
<h2>同じ話題を繰り返すとどうなる？</h2>
<p>英語を第二言語として学ぶ24人を対象に、de Jong と Perfetti は、4分、3分、2分と持ち時間を短くしながら話す練習を3回の授業で行いました。毎回、同じ話題で3本話す人と、別々の話題で話す人がいました。</p>
<p>練習中は両グループで話し方の流暢さが向上し、練習後のテストでも改善が保たれたのは、同じ話題で繰り返したグループでした。</p>
<p>研究で扱ったのはスピーチの流暢さです。ここで紹介した1分ずつの道案内の会話は、反復の考え方を取り入れたAKT語学の練習案です。この3分間で会話力全体が伸びるかどうかは、この研究からは分かりません。</p>
<p>出典　de Jong, N. &amp; Perfetti, C. A.（2011）<a href="https://doi.org/10.1111/j.1467-9922.2010.00620.x" lang="en">Fluency Training in the ESL Classroom: An Experimental Study of Fluency Development and Proceduralization</a>, Language Learning, 61, 533–568.</p>
<h2>明日は、駅をホテルに替えてみよう</h2>
<p>明日、この記事を開く前に「ホテルへの行き方を聞く」「角で左と聞いて確認する」の二つを声に出してみてください。質問が出たら一つ、確認もできたら二つ。止まった方だけをもう一度練習しましょう。</p>
<p>AKT語学の英語クイズでも、選択肢を見る前に自分の答えを一度声に出してみてください。正解を読んだら画面から目を離し、自分が使いそうな場面でもう一度。今日の練習はその一問で十分です。</p>""",
     "/articles/english-borrow-lend/", "次の場面で練習する　友達に充電器を借りるには？"),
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
<section class="article-trial" aria-labelledby="trial-title">
<h2 id="trial-title">『習慣の力』を無料で1問体験</h2>
<p>退屈すると、気分転換をしたくて動画を開きます。見終わると気持ちが軽くなりました。</p>
<p><strong>この場面で「ルーチン」に当たるのはどれ？</strong></p>
<p>選択肢を押すと解説が開きます。記事内の体験は名著クイズの無料50回答に含まれません。</p>
<details name="habit"><summary>A　退屈を感じる</summary><p>惜しい！ 退屈は行動を始める「きっかけ」です。そのあと実際にしたことを探しましょう。</p></details>
<details name="habit"><summary>B　気分を変えたいと思う</summary><p>惜しい！ これは行動の目的です。気分を変えるために何をしたでしょう？</p></details>
<details name="habit"><summary>C　動画を開いて見る</summary><p><strong>正解！</strong> きっかけのあとに繰り返す行動がルーチンです。動画の代わりに散歩を始めたら、散歩が新しいルーチンになります。</p></details>
<details name="habit"><summary>D　気持ちが軽くなる</summary><p>惜しい！ 気持ちが軽くなったことは行動の後に得た「報酬」です。その直前の行動を選んでみましょう。</p></details>
</section>
<p>出典　チャールズ・デュヒッグ『習慣の力』。夕食と動画の場面はAKT語学の練習例です。</p>""", "/meicho/", "名著クイズで自己啓発・習慣の問題を解く"),
    ("lecture-notes-cloze", "AKTクイズ", "講義ノートから穴埋め問題を作る方法｜板書写真を使った例",
     "板書の読み取りから、答えを一つに絞った問題の保存までを、実際に入力できる例文で紹介します。",
     """<p>板書を撮ったら、まず「あとで何を思い出せたら正解か」を一つ決めます。たとえば統計の授業で用語の意味を覚えたいなら、定義を残して用語だけを隠します。</p>
<h2>そのまま試せる入力例</h2><p>AKTクイズで「テキストから作る」を選び、次の文を講義ノート欄に入力します。</p><blockquote>データの値をすべて足し、個数で割った値を【算術平均】という。</blockquote><p>【 】で囲んだ「算術平均」が答えになります。解き方を練習したい場合は「2、4、9の算術平均は【5】である」のように、隠す対象を計算結果に変えます。</p>
<h2>板書写真から作るとき</h2><ol><li>「写真から作る」で板書を選びます。</li><li>読み取り結果を写真と照らし合わせ、数字や用語を直してから答えを【 】で囲みます。</li><li>問題を作成し、設問だけを読んで答えが決まるか確認して保存します。</li></ol>
<p>「代表値の一つは【算術平均】」では中央値も正解になりえます。「すべて足し、個数で割る」という条件を残すと、後から解いた自分も迷いません。</p>""", "/quiz/", "ノートから最初の1問を作る"),
]


TRIALS = {
    "english-speaking-practice": (
        "道を聞いたら「Turn right at the library.」と返ってきました。場所と方向をそのまま確認するなら？",
        "en", "B", [
            ("Left at the library?", "図書館は合っています。left は左なので、曲がる方向が逆です。"),
            ("Right at the library?", "right（右）と the library（図書館）を繰り返せば、短いひと言で確認できます。"),
            ("Right at the bookstore?", "右は合っています。bookstore は本屋です。図書館は library です。"),
            ("Straight past the library?", "これは「図書館を通り過ぎてまっすぐ？」。曲がる指示が抜けています。"),
        ]),
    "english-borrow-lend": (
        "昨日、私が友達に自転車を貸しました。空欄に入るのはどれ？　I ___ my bike to a friend yesterday.",
        "en", "D", [
            ("borrowed", "borrowed は「借りた」。借りた友達を主語にすると My friend borrowed my bike. です。"),
            ("lend", "貸す側の動詞は合っています。yesterday があるので過去形にしましょう。"),
            ("borrow", "borrow は自分が借りるときに使います。今回は自転車を渡した側が主語です。"),
            ("lent", "lend の過去形は lent。「誰に」は to a friend で表せます。"),
        ]),
    "korean-restaurant-count": (
        "友達が先に1人で入店し、あなたも合流しました。店員さんにグループ全員の人数を伝えるなら？",
        "ko", "A", [
            ("두 명이에요.", "友達とあなたで2人。둘（2）は 명 の前で 두 に変わります。"),
            ("둘 명이에요.", "人数は合っています。명 を続けるときは 둘 を 두 に変えます。"),
            ("한 명이에요.", "これは「1人です」。先に入った友達も数えましょう。"),
            ("세 명이에요.", "これは「3人です」。友達1人とあなたで合計2人です。"),
        ]),
    "recall-after-correct": (
        "ホテルで傘を借ります。「우산을 빌릴 수 있을까요?」のうち、「借りる」に当たる部分を辞書で引くときの形は？",
        "ko", "C", [
            ("우산", "우산 は「傘」。借りたい物の名前です。"),
            ("빌려주다", "こちらは「貸す」。傘を渡すホテルの人の側から見た動作です。"),
            ("빌리다", "빌릴 の辞書形は 빌리다（借りる）です。画面を隠して「傘を借りる」ともう一度言ってみましょう。"),
            ("있다", "ここでは 수 있다 で「〜できる」を表します。何をするかはその前にあります。"),
        ]),
    "lecture-notes-cloze": (
        "「中央値」という用語を覚えたいとき、空欄の答えが一つに決まる講義ノートはどれ？",
        "ja", "B", [
            ("代表値の一つを【中央値】という。", "代表値には算術平均や最頻値もあります。値の選び方を残しましょう。"),
            ("3つの数を小さい順に並べたとき、真ん中の値を【中央値】という。", "並べる順番と選ぶ位置が残るので、用語を隠しても定義から答えられます。"),
            ("最も多く現れる値を【中央値】という。", "これは最頻値の定義です。出現回数と並べたときの位置を区別しましょう。"),
            ("すべての値を足して個数で割った値を【中央値】という。", "この計算で求めるのは算術平均です。中央値は並べたときの位置で決まります。"),
        ]),
}


def render_trial(slug, subject):
    if slug not in TRIALS:
        return ""
    question, lang, answer, options = TRIALS[slug]
    note = "本編の学習記録には残りません。"
    if subject == "AKTクイズ":
        note = "無料で保存できる50問の枠は使いません。"
    parts = [
        '<section class="article-trial" aria-labelledby="trial-title">',
        f'<h2 id="trial-title">{escape(subject)}を無料で1問体験</h2>',
        f'<p><strong>{escape(question)}</strong></p>',
        f'<p>選択肢を押すと解説が開きます。{note}</p>',
    ]
    for letter, (choice, reason) in zip("ABCD", options):
        result = "<strong>正解！</strong>" if letter == answer else "惜しい！"
        parts.append(
            f'<details name="trial"><summary>{letter}　<span lang="{lang}">{escape(choice)}</span></summary>'
            f'<p>{result} {escape(reason)}</p></details>'
        )
    return "".join(parts) + "</section>"


def publish(page, write):
    index = "/articles/"
    cards = []
    paths = [index]
    for slug, subject, title, description, body, target, action in ARTICLES:
        path = f"{index}{slug}/"
        title = escape(title)
        section = {"韓国語":"korean", "英語":"english", "名著クイズ":"meicho", "AKTクイズ":"quiz"}[subject]
        practice = f'<a class="button" href="/{section}/">{subject}を開く →</a>'
        pricing = f'<p><a href="/premium/?app={section}">{subject}の個別プランを見る（月額480円・税込）</a></p>'
        related = f'<p><a href="{target}">{action}</a></p>' if target != f"/{section}/" else ""

        trail = f'<nav class="crumbs" aria-label="パンくず"><ol><li><a href="/">ホーム</a></li><li><a href="{index}">学習記事</a></li><li aria-current="page">{subject}</li></ol></nav>'
        content = f'{trail}<article><h1>{title}</h1>{body}{render_trial(slug, subject)}<section><h2>クイズで練習する</h2>{practice}{related}{pricing}<p><a href="{index}">学習記事の一覧へ</a></p></section></article>'
        write(path.strip("/")+"/index.html", page(path, title+"｜AKT語学", description, content, plan=section))
        cards.append(f'<li><h2><a href="{path}">{title}</a></h2><p>{description}</p></li>')
        paths.append(path)
    write("articles/index.html", page(index, "学習記事｜AKT語学", "韓国語、英語、名著、講義ノートの学習記事。具体例と練習問題から各分野のクイズに進めます。",
          '<h1>学習記事</h1><ul>'+''.join(cards)+'</ul>'))
    return paths
