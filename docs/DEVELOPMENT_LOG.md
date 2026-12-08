# 開発履歴

## 2026-12-08〜09 初回ローカル実装

公式サイトのリポジトリ `akitonntonn/akitosite` を専用ディレクトリにクローンし、公開コミット `949f635` を基準に修正。ローカル差分まで。Cloudflare設定、GitHubのブランチ、本番、既存の外部ホストには反映していない。

| 対応 | 主なファイル |
|---|---|
| トップにHTMLでサービス導線、検索メタ・Person＋WebSite、連絡先の実リンク | `index.html`、`privacy/index.html` |
| 存在しないURLに回復導線、3つのサービス一覧と固有メタ・パンくず | `404.html`、`games/`、`tools/index.html`、`diagnosis/`、`assets/hub.css` |
| ドリンク原価計算機。ロス・副材料・売価、2案比較、共有、条件付き計測 | `tools/drink-cost/` |
| トップ背景をWebPへ。既存PNGは古いブラウザ向けとOGPで使用。店舗写真は遅延読込 | `assets/hero-bar-ai.webp`、`style.css`、`index.html` |
| 17件のサイトマップ、4枚のOGP、公開紹介文案の生成 | `sitemap.xml`、`scripts/site-seo.py`、`scripts/sitemap-routes.json`、`scripts/generate-og.py`、`scripts/release-kit.py` |
| 管理資料と補助スクリプトにnoindexヘッダーを宣言 | `_headers` |
| 回帰検査 | `scripts/drink-cost.test.mjs`、`.github/workflows/site-check.yml` |

### ビルド・テスト

- 静的サイトにバンドル工程はない。 `python3 scripts/site-seo.py` で生成し、同コマンドの `--check` で17 canonical、title、description、導線、OGPの存在を検証。 `node --test scripts/drink-cost.test.mjs` で計算の4件を検査。
- Braveのローカルブラウザで幅360pxと1440px。トップ背景はWebPを取得し、PNGを取得しないことを確認。トップ→便利ツール→計算、比較追加・削除、不正入力、結果へのフォーカス、モック計測、9ゲーム・4診断一覧、横スクロール、JS無効時の既存診断への導線を検証。404画面の表示はローカルのテスト応答で検証。Cloudflareエッジで404が返ることは反映後に確認する。
- 既存の9ゲーム・5外部作品、制作ツール2件へのHTTP到達を確認。既存APIに対する有料リクエスト、問い合わせ送信、決済は実行していない。
- トップ画像は1,588,022 Bから88,972 Bへ、約94.4%減。比較はファイルサイズ。公開環境のLCP、INP、CLSは測定待ち。

### 再生成

- OGPは `python3 scripts/generate-og.py --font <日本語対応フォント>`。Pillowが利用できる環境で実行。生成済み画像で通常の静的配信が可能。今回のプレートはサイトの配色とブランド名から作成。
- 紹介文案は `python3 scripts/release-kit.py /tools/drink-cost/ --name ドリンク原価計算機 --task 'ボトルの仕入れを見直したい' --demo '仕入れ価格を変えて2案の原価を表示' --result '条件Aの1杯原価は132.86円の例'`。出力先は標準出力。
- 静的ページの簡易確認は `python3 -m http.server --bind 127.0.0.1 3333`。Pagesの拡張子なしURL、404とFunctionsは単純な静的HTTPサーバーと挙動が異なる。

### 残課題

公開前に問い合わせの送信先、AI課金のガード、承認対象のサイト設定を確認。公開後に主要URLのHTTP、旧URL、SNSプレビュー、GSCとGA4、実測CWVを確認し、初回値を記録する。次の機能判断は会話ネタ・ゲーム進行・割り勘から、既存のゲームと検索意図を照合して選ぶ。

## 2026-12-09 本番反映

公開承認を受け、先に進んでいた `main` を取り込んでサイトマップを再生成。既存の `/money-game/` と `/meicho/` を含む19件に更新。`/games/` と `/tools/` に導線を加え、既存の `/hininchi/` の表示名を「10の力ジム」に揃えた。問い合わせ先・課金APIの運用確認は既存機能の残課題。
