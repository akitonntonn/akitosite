# アクセス解析・改善記録

## 基準値

2026-12-08時点。Cloudflare Web Analyticsのビーコン、AdSenseタグ、Google所有権確認用metaを公開HTMLで確認。プロパティの権限、GA4タグ配信、数値の受信は未確認。公開版の19件はサイトマップのURL件数で、インデックス済みページ数は未確認。

| KPI | 取得先・定義 | 基準値 |
|---|---|---|
| 月間PV・月間ユーザー | GA4 Pages and screensのViewsとアクティブユーザー。CloudflareのPV・Visitsは別指標として並べる | 未確認 |
| 自然検索流入 | GA4 Organic Searchのセッション。Google検索クリックはSearch Consoleの別指標 | 未確認 |
| 表示回数・クリック・CTR・掲載順位 | Search Consoleの検索パフォーマンス。クエリ、ページ、デバイス、国別に記録 | 未確認 |
| インデックス済みページ・外部リンク | Search Console「ページ」と「リンク」。編集対象はURL検査で選択canonicalを確認 | 未確認 |
| ツール利用回数・SNS共有操作 | 有効な計算完了の `service_use` と共有リンクの `share_click`。後者はXへの遷移操作の数 | 未確認 |
| リピート率 | 対象期間のGA4のReturning users ÷ Total users。ユーザー識別の限界を記録 | 未確認 |
| 問い合わせ・事業遷移・CV率 | `/web/` のメールリンクと下書き起動は `inquiry_intent`、事業遷移は `business_link_click`。実際の問い合わせ数は受信箱で集計。LINEクリック、予約成立も別々に記録 | 未計測 |
| 広告収益 | AdSenseダッシュボードで日付・確定状態と通貨を記録 | 未確認 |

## イベントの実装状況

- ドリンク計算成功時に `service_use`、X共有リンクに `share_click`。送信項目は `service_id`、`mode`、共有方法などの固定値。仕入れ額・入力・計算結果は渡さない。承認済みのタグが `gtag` を提供した場合に受信される。ローカルテストはモックを使用。
- ゲーム開始と診断完了は次の実装。外部サービスでの完了計測は管理権限とプライバシーを確認した後に検討。
- 設定後、GA4 DebugViewとRealtimeで1回の操作につき1件か確認し、独自ディメンションを必要に応じて設定。プロパティ共有は閲覧者権限から。Googleサービスの登録と計測タグの本番配備は承認対象。[GA4イベント](https://support.google.com/analytics/answer/9322688)

## 2026-12-09 公開後の計測確認

- Cloudflare Web AnalyticsのGraphQL APIから、`akitosite.com` の公開前PV・Visits・モバイルのCore Web Vitalsを取得した。測定値はGitの追跡対象外にした `docs/ANALYTICS.local.md` に記録。Cloudflare VisitsとGA4ユーザー数は別の指標として扱う。[Cloudflareの指標定義](https://developers.cloudflare.com/web-analytics/data-metrics/high-level-metrics/)
- Search Consoleで旧 `akitosite.pages.dev` のオーナーを確認後、本番ドメイン `akitosite.com` をDNS TXTで所有権確認。2026-12-09に本番サイトマップを送信し、同日の読み込み結果「成功しました」と検出URL 19件を確認した。検索クリック数と個別URLのインデックス状況は未確認。
- Google Analyticsのアカウント切替画面に公式サイト用のプロパティを確認できず。収集開始には対象プロパティとウェブストリームの確認、承認したタグの配備が必要。既存の `service_use` と `share_click` は実データの受信を未確認。
- 12月3日〜8日（JST）を初回基準とし、12月10日〜15日の同じ曜日・日数のデータを12月16日以降に確認する。12月9日は公開と試験が混在するため比較対象外。短期の差は傾向確認に使い、増減を施策の効果と断定しない。
- Cloudflare Pagesの読み取りAPIでは環境変数情報が返らず、既存問い合わせの送信先が非公開か、AIの利用上限が本番で有効かは未確認。フォームの送信や課金APIの呼び出しは伴わないソース確認を行った。

### 新規4ページのURL検査（2026-12-09 JST）

| URL | Googleインデックスの状態 | 公開URLテスト・対応 |
|---|---|---|
| `/tools/drink-cost/` | 検出 - インデックス未登録 | 公開テストは登録可能。インデックス登録をリクエストし、優先クロールキューへの受付を確認 |
| `/tools/` | 検出 - インデックス未登録 | サイトマップから検出済み |
| `/diagnosis/` | 検出 - インデックス未登録 | 公開テストは登録可能 |
| `/games/` | URLがGoogleに認識されていません | 送信済みサイトマップには掲載。個別URL検査で検出とクロールを再確認する |

4件とも前回クロール・Google選択の正規URLは検査結果に未表示。公開URLテストの可否はインデックス登録状況と別。12月16日の流入確認に合わせ、同じ4件の登録・最終クロール・正規URLを再確認する。[GoogleのURL検査](https://support.google.com/webmasters/answer/9012289?hl=ja)

## 2026-12-10 事業導線の計測準備

| イベント | 発生条件 | 固定パラメータ |
|---|---|---|
| `business_link_click` | トップから事業一覧・既存事業に移動、または `/business/` の5カードを選択 | `entry_point` は `top_services`、`top_job`、`business_directory`。`business_destination` は `directory`、`web`、`bar`、`career`、`realestate`、`consult` |
| `inquiry_intent` | `/web/` のメールリンクを選択、または有効なフォームで下書きを開く操作 | `contact_method` は `email_link` または `email_draft` |

氏名、メールアドレス、本文、入力値、メールアプリが開いたかどうかはイベントに含めない。実際の問い合わせは受信箱で同じ会話を1件として数え、テストと迷惑メールを除いた週単位の件数のみ記録する。事業一覧の公開版はサイトマップ20URL。

模擬タグで検証し、計測コードは `095518e` で本番反映した。公開3ページでスクリプトの配信を確認し、測定IDとGA4タグは未設定。読み取りで確認できたGA4プロパティにデータストリームがなく、`akitosite.com` の測定IDを確認できなかった。計測を有効にするには `akitosite.com` 用のGA4ウェブストリームとタグを確認し、承認後に読み込む。`/`、`/business/`、`/web/` の `business-analytics.js` 読み込みタグの `data-ga4-id` に同じ測定IDを設定し、`send_to` で対象プロパティを指定する。DebugViewで11導線の識別子と問い合わせ2操作を照合する。Cloudflare Web Analyticsではページ閲覧を確認できる。 [Cloudflareのカスタムイベント対応](https://developers.cloudflare.com/web-analytics/faq/)・[Googleタグの設定](https://developers.google.com/tag-platform/gtagjs/configure)

### GA4接続後の確認

- 公式サイト用のGA4プロパティでウェブストリームのURL `https://akitosite.com` と測定IDの一致、データ除外のメールアドレス設定が有効なことを確認した。
- `db111d9` で本番のトップ、事業一覧、ホームページ制作にGoogleタグを接続。配信先を独自ドメインに限定し、プライバシーポリシーに対象ページと計測内容を記載した。
- 公開ページを閲覧し、事業一覧から制作ページへのクリック後に、公式サイト用GA4のリアルタイムに `page_view` と `business_link_click` が表示された。`inquiry_intent` は模擬タグで検証済み。ブラウザのメールアプリ起動制限により、本番での受信は未確認。

### ゲームとドリンク原価計算機の計測追加

| イベント | 発生条件 | 固定パラメータ |
|---|---|---|
| `game_guide_click` | ゲーム一覧から「スマホ1台で遊べるゲーム3選」を開く | `entry_point=games_directory` |
| `game_open_click` | ゲーム一覧の11本、またはガイドの3本へのリンクを選択 | `game_id`、`entry_point`（`games_directory` または `one_phone_guide`） |
| `service_use` | ドリンク原価計算機で有効な計算が完了 | `service_id=drink_cost`、`mode`（`single` または `compare`） |
| `share_click` | ドリンク原価計算機のX共有リンクを選択 | `service_id=drink_cost`、`item_id=drink_cost`、`content_type=tool`、`method=x` |

ゲームリンクはクリック数として集計する。ゲーム内の開始やクリア、Xでの投稿成立はこの計測の対象外。原価計算機は計算の種類と回数を記録し、仕入れ額などの入力・計算結果はイベントに含めない。模擬タグと端末幅390pxのブラウザで検証済み。本番公開後はリアルタイムでイベント名とパラメータを確認し、一覧と記事の比較には導線別の閲覧数も使う。

`b2c8fa4` を本番反映。公開サイトでゲーム一覧からガイドへ移動し、ガイドから古今東西のゲームを開いた。原価計算機では単独と比較を1回ずつ実行。GA4のリアルタイムに `game_guide_click` と `game_open_click` が1件ずつ、`service_use` が2件表示された。計測の確認操作を含む数字であり、利用実績の基準値には用いない。`share_click` は模擬タグで確認済み。

## 2026-12-10 公式プロフィールのインデックス登録リクエスト

Search Consoleの `akitosite.com` ドメインプロパティで `https://akitosite.com/about/` を検査した。リクエスト前は「URL が Google に認識されていません」で、参照元サイトマップと前回クロールは未表示。公開ページのHTTP 200、同じURLのcanonical、noindexがないこと、公開サイトマップへの掲載を確認した。

URL検査から登録をリクエストし、「インデックス登録をリクエスト済み」と優先クロールキューへの追加を確認した。インデックス登録の完了は確認待ち。 [GoogleのURL検査](https://support.google.com/webmasters/answer/9012289?hl=ja)

同日22時台（JST）に再検査し、「URL は Google に登録されています」と「ページはインデックスに登録済みです」を確認。前回クロールは画面表示で2026/12/10 21:19:46、スマートフォン用Googlebot。Googleが選択した正規URLは検査対象の `/about/`。パンくずリスト・プロフィールページは各1件有効。検索での表示回数、順位、クリックは未確認。

### 会話ネタジェネレーターの計測準備

`service_use` は利用者がお題を引いたときに1件。パラメータは `service_id=conversation_topics` と固定の `mode`（`first_meeting`、`friends`、`gathering`）。`share_click` はお題のコピー操作とX共有リンクのクリックを `method`（`copy` または `x`）で区別する。具体的な質問、回答、コピー内容を送らない。模擬タグで検証済み。本番公開後にGA4の受信を確認する。

`918d103` の本番反映後、初対面と友達の場面を1回ずつ操作し、GA4リアルタイムの `service_use` 詳細で `service_id=conversation_topics` を2件確認した。動作確認分のため利用実績の基準値から除外する。共有イベントの本番受信は未確認。

同日、Search Consoleの `akitosite.com` ドメインプロパティで会話ネタジェネレーターを検査した。検査時点ではGoogleに認識されていなかったため、インデックス登録をリクエストし、優先クロールキューへの追加を確認。実際の登録完了は次回確認する。

2026-12-11に再検査し、インデックス登録完了と、Googleが選択した正規URLが `/tools/conversation-topics/` であることを確認した。前回のクロールは画面表示で2026/12/11 1:24:19、スマートフォン用Googlebot。検索順位・表示回数・クリックは未確認。

### ゲーム進行プランの計測準備

`game_plan_generate` は `/media/party-games-one-phone/` でボタンを押して結果が表示されたときに1件。 `participant_group` は `two` または `three_to_four`、 `duration_minutes` は5・10・20の固定値。模擬タグで6組と不正値の非送信を確認した。公開後にリアルタイムの受信を確認し、人数別・時間別の利用と、同じ記事からゲームを開くクリックの経過を確認する。

### 割り勘計算機の計測準備

`service_use` は割り勘の計算結果を表示したときに1件。固定値の `service_id=split_bill` と `mode=equal` または `drinks_separate` を送る。 `share_click` は集金文のコピー操作とX共有リンクの選択を `method=copy` または `x` で区別する。金額、人数、集金文を送らない。模擬タグで入力エラーの非送信と送信項目を検証済みで、本番での受信確認は公開後に行う。

### チンチロのルールガイドと役判定

ゲーム一覧からチンチロのガイドを開くと `game_guide_click` に `entry_point=games_directory` と `guide_id=chinchiro_rules` を記録する。ガイドから既存ゲームを開くと `game_open_click` に `game_id=chinchiro` と `entry_point=chinchiro_rules` を記録する。既存のスマホ1台ガイドの送信項目は従来どおり。

役判定の結果表示を `service_use`、Xの共有リンク選択を `share_click` とし、 `service_id=chinchiro_role_check` を使う。出目・判定結果は送らない。模擬タグで各イベント、既存導線、ローカルの非送信を検証した。実際のGA4受信は公開後に確認する。

### 2026-12-11 公開後の受信確認

`bf92645` の公開後、幅390pxのブラウザで進行プラン1通り、割り勘2方式、チンチロの役判定1回を操作した。公式サイト用GA4リアルタイムに `game_plan_generate` 1件と `service_use` 3件が表示された。 `service_id` の内訳は `split_bill` 2件、 `chinchiro_role_check` 1件。 `game_guide_click` も2件表示。いずれも公開後の試験操作で、利用実績の基準値から除外する。共有イベントの本番受信は未確認。

### ランダムチーム分けの計測準備

チーム分けの結果を表示したときに `service_use` を送る。固定値は `service_id=team_split` と `mode=numbers` または `names`。 `share_click` の `method` は `copy` または `x`。入力した呼び名、人数、チーム数、組み合わせは計測対象外。模擬タグで不正入力の非送信と送信項目を確認済み。本番での受信は公開後に確認する。

`f0c7edd` の本番公開後、幅390pxで番号と呼び名を1回ずつ操作し、リアルタイムの `service_use` の詳細で `service_id=team_split` を2件確認した。計測確認のため利用実績の基準値から除外する。共有イベントの本番受信は未確認。

### 飲み会予算計算機の計測準備

`service_use` は計算結果を表示したときに1件。固定値は `service_id=party_budget` と `mode=base` または `absence`。 `share_click` の `method` は `copy` または `x`。金額、人数、会費案は送らない。計算失敗時の非送信とコピー時のイベントを模擬タグで検証済み。本番の受信確認は公開後に行う。

## 判定の運用

1. 公開日、公開前28日と公開後28日、流入別・デバイス別の数字、対象URL、対応した変更を保存する。タイムゾーンはJST基準で原データのタイムゾーンも記録する。
2. 表示回数が多くCTRが低いページでは、同端末・同クエリで掲載順位と検索意図を確認。11〜30位のクエリは実際にページで課題を解けるか点検。具体的な改稿は一度に1仮説にする。
3. 利用が続くページはイベントと利用者の声から改善。離脱は、ツールを使い終えた離脱とエラー・導線障害を分ける。検索意図が重複する場合は複数ページの実績を確かめて統合を検討する。
4. 公開直後はリンク・受信の不良を確認。データ不足・季節性・複数変更の影響がある場合は「判断保留」と記録する。

Core Web Vitalsは公開後にGSC／CrUXでモバイルのLCP・INP・CLSを記録する。未集計の期間はLighthouseのモバイル条件で主要4URLを複数回測定。ラボのTBTと実測INPは別列に置く。[Web Vitals](https://web.dev/articles/vitals)

### 幹事ガイドと予算→割り勘の引き継ぎ（2026-12-11 実装）

| イベント | 発生条件 | 固定パラメータ |
|---|---|---|
| `host_guide_click` | `/media/party-host-guide/` から各ツール・ガイドを開く | `step` は `before`、`party`、`payment`。`destination` はツールの識別子 |
| `tool_handoff` | 予算計算機の結果から割り勘計算機を開く | `service_id=party_budget`、`destination=split_bill` |

人数と予算はURLのハッシュで渡し、割り勘計算機が読み取り後にURLから消す。金額・人数はイベントに含めない。
