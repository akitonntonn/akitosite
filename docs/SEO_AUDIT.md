# SEO・技術監査

調査日 2026-12-08（JST）。GitHub公開ソース、Cloudflare Pages設定の読み取り、公開HTTP応答、国内ウェブ検索を使用。公開基準コミットは `949f635`。監査対象は公式サイトから到達できる公開サービスと確認可能なソース。

## 技術・公開環境

| 項目 | 確認結果 |
|---|---|
| ルートの構成 | HTML、CSS、Vanilla JS。ビルドコマンドなし。Cloudflare PagesのGit連携でGitHub `akitonntonn/akitosite` のルートを配信。本番 `main` の自動デプロイは有効 |
| ディレクトリ | ルートにトップ・共通スタイル・スクリプト。各サービスのディレクトリにHTML、`assets/` に画像・映像など、`functions/` にPages Functions、`scripts/` にビルド不要の補助処理 |
| 別アプリ | `bar-ai-poster/` はNext.js 15、React 19、Tailwind、TypeScriptとnpmロックファイル。公式PagesにはこのアプリのNext.jsビルド設定なし。アプリの本番稼働と別のホストは未確認 |
| ルーティング | ディレクトリURLと拡張子なしのHTML。既存2ツールの `.html` はCloudflareが拡張子なしへ308。旧 `akitosite.pages.dev/pomodoro/` とHTTPトップは301。旧ホストのAPIとブランチプレビューはリダイレクトの対象外。wwwはDNS解決できなかった |
| 連携 | 公開トップにはAdSense、Cloudflare Web Analytics、Google Fonts。外部導線はInstagram、Apple Music、Spotify、LINE、Google Maps。バックエンドのコードにAnthropic、Stripe、KV、GitHub Issues、YouTube字幕の連携。読み取りAPIの応答から本番の問い合わせ先、AIキー、AI上限の設定有無を確定できず、稼働状況と課金設定は未確認。K-POPカレンダーはGitHub Actionsで日次データ更新 |
| ヘッダー・キャッシュ | HTTPS 200、トップに `nosniff` とReferrer-Policy、HTMLは再検証、トップPNGにはETagと4時間のmax-ageを観測。トップ応答にCSP、HSTSを確認できず。ホスティング全体の設定は別途確認 |
| API・個人情報 | 課金型APIは日次上限と公開範囲を設定側を含めて確認。問い合わせはGitHub Issuesへ送る実装なので、送信先の非公開性・権限・削除手順とポリシーとの整合を管理者側で確認する。公開先への送信や決済は今回の監査では実行せず |
| モバイル・アクセシビリティ | レスポンシブCSSとviewportあり。既存トップのモバイルタブはクリックで切替。矢印キー操作、映像の停止と動きを抑える設定、各旧アプリのキーボード・読み上げ・コントラストは別途確認 |
| 表示速度・処理 | トップは1,588,022 BのCSS背景PNG、4書体ファミリー、画面外を含む3本の自動再生動画素材（ファイル計約8.8 MiB）。JSはモバイル用とデスクトップ用の作品カードを個別に作り、ギャラリー全件を複製してアニメーションする。動画の実転送量・メモリ・CPUは未定量 |
| Core Web Vitals | PageSpeed Insights APIがHTTP 429。公開CrUX値は未確認。LCP・INP・CLSとも判定保留。目標はモバイルの75パーセンタイルで2.5秒、200ms、0.1以下。CrUX／Search Consoleとラボ測定を使い分ける。[Web Vitals](https://web.dev/articles/vitals) |

## ラボ測定（2026-12-11）

PageSpeed Insights APIの制限を避けるため、手元のLighthouse 12（モバイル想定・Brave）で本番を測定。`scripts/lab-vitals.sh` で再実行できる。実利用者のCrUXではなく、1回の測定値。

| URL | スコア | LCP | CLS | TBT |
|---|---:|---:|---:|---:|
| `/` | 62 | 7.4 s | 0.001 | 50 ms |
| `/games/` | 99 | 1.1 s | 0 | 100 ms |
| `/tools/split-bill/` | 99 | 1.8 s | 0 | 90 ms |
| `/media/party-host-guide/` | 99 | 2.0 s | 0 | 70 ms |

トップのLCP要素は背景 `.hero-bg`。描画を止める読み込みはGoogle Fonts（4書体）、`style.css`、`script.js`で推定約2.6〜3.3秒。総転送量約4.8 MiBのうち、ゲーム紹介画像（約467 KB）と作品画像（各240〜350 KB）が大きい。次の改善候補は書体の削減、画像のWebP化と遅延読み込み。

## 公開済みサービス・導線

| 公開先 | 確認できた機能・サイト |
|---|---|
| `akitosite.com` | トップの作品集・画像ギャラリー・AI動画・楽曲紹介・BAR・連絡、NBA選手タイプ診断 `/nba-shindan/`、おすすめK-POP診断 `/kpop-shindan/`、K-POPカムバカレンダー `/kpop-comeback/`、ポモドーロ勉強タイマー `/pomodoro/`、AKT献立 `/kondate/`、韓国語学習 `/korean/`、7つの力ジム `/hininchi/`、AI切り抜き設計図 `/tools/clip-finder`、SNSリパーパス `/tools/sns-repurpose` |
| 公式事業導線 | 転職支援 `/career/`、ホームページ制作 `/web/`、不動産紹介 `/realestate/`、その他相談 `/consult/`、BARは `/#bar` から別ドメインへ。規約系は `/privacy/` と `/korean/{privacy,terms,tokushoho}` |
| どこでも飲みゲー | [ポータル](https://coruscating-mermaid-1fe091.netlify.app/)に、[古今東西](https://brilliant-wisp-4ca35a.netlify.app/)、[お酒判断](https://eclectic-centaur-efe8f8.netlify.app/)、[お酒ルーレット](https://idyllic-kleicha-262234.netlify.app/)、[チンチロ](https://lovely-bonbon-b890b5.netlify.app/)、[キングスカップ](https://clinquant-crisp-ae30f2.netlify.app/)、[2〜12](https://meek-banoffee-4ee6b4.netlify.app/)、[High&Low](https://high-low-6oc.pages.dev/)、[王様ゲーム](https://king-game-eqp.pages.dev/)、[港区女子ゲーム](https://minatoku-girls.pages.dev/) |
| その他の外部作品 | [スーパーマルチ診断](https://personaly.pages.dev/)、[相性診断](https://aisyou-shindan-8xb.pages.dev/)、[BARアニメ](https://movie-bar.pages.dev/)、[BARカードコレクション](https://bar--cardcollection.pages.dev/)、[BAR公式](https://soft-fire-7501.matudairakinomasa.workers.dev/) |
| 公開状態の確認待ち | Next.js版BARポスター、ソースのみにある補助スクリプト、一覧外のアプリ・別名ドメイン。管理画面に設定された両ドメインのほかに、同一プロジェクトへ接続されたドメインはなし |

## SEOの確認

| 項目 | 結果（本番基準） |
|---|---|
| Search Console・インデックス | トップに所有権確認用metaあり。プロパティの有効性・登録数・Google選択canonical・クエリ・被リンクは権限未確認。公開検索の `site:` による確認ではGoogleの登録有無を確定できない。[URL検査](https://support.google.com/webmasters/answer/9012289) |
| Google Analytics 4 | HTMLとソースからGA4ローダーを確認できず。一部事業CTAに `gtag` の条件付き呼び出し。AdSenseとCloudflareビーコンは確認。GA4の受信、月間PV、ユーザー数、検索CTR、収益は未確認 |
| サイトマップ・robots.txt | 両方200。robotsは全体を許可し、サイトマップを宣言。公開サイトマップは12URLで `/hininchi/` が未掲載。韓国語アプリの規約系HTMLはページ側にnoindex |
| canonical・メタ | トップは自己canonical、title・description・OGPあり。サイトマップ掲載の主要アプリ・事業ページにも固有title等あり。サイトのプライバシーページ、2つの制作ツールでcanonicalやdescriptionの不足。Web制作と7つの力ジムには専用OGP画像なし |
| 見出し・HTML | トップのH1はブランド、主要セクションはH2、一部カードはH3。事業とゲームポータルへのリンクは静的HTMLで取得可能。多くのアプリ・作品・SNSリンクはJSで生成。韓国語・カレンダー等の操作画面はJSへの依存あり |
| 構造化データ | 主要アプリにWebApplication、一部事業ページにFAQPage。トップにPersonとWebSiteを追加する差分を作成。各ページが表示する内容と一致させ、リッチリザルトの表示は別途確認 |
| 404・重複 | 存在しない通常パスと `/tools/nothing.html` が同じトップ表示で200。トップ階層の `404.html` 不在によるPagesのSPAフォールバックと一致。これ以外の重複候補は旧URLと拡張子付きURLで、確認した例は転送済み。[Cloudflareの404仕様](https://developers.cloudflare.com/pages/configuration/serving-pages/) |
| 外部リンク・リンク切れ | ポータル、掲載9ゲーム、外部作品5件、制作ツール2件のHTTP 200を確認。全SNS、各アプリのアセットや動的リンク、リンク先の操作完了までは未確認 |

## 改善優先度

| 優先 | 重要度 | 緊急度 | 工数目安 | 対応 |
|---|---|---|---|---|
| P0 | 高 | 今回 | 小 | カスタム404と復帰導線。主要な新規階層をHTMLでクロール可能にする |
| P0 | 高 | 公開判断前 | 小〜中 | 問い合わせの保管先と有料APIの上限を管理者環境で確認。既存送信先とAPI挙動を変更する場合は個別に検証 |
| P1 | 高 | 今回 | 小 | トップ画像をWebP化。既存PNGもOGPと対応ブラウザ用に維持。サイトマップ生成と検査 |
| P1 | 高 | 初回公開後 | 小〜中 | GSCのプロパティとアクセス解析を読み取り、基準を記録。動画を別途パフォーマンスプロファイル |
| P2 | 中 | 31〜60日 | 中 | コンテンツのH1・OGP・構造化データの棚卸し、操作時のアクセシビリティ検証、遅延読み込み |
| P3 | 中 | 61〜90日 | 中〜大 | 旧ゲームの同一ドメイン移行は1件から。計測と旧URLの管理ができることを条件とする |
