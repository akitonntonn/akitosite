# BAR AI Poster（プロトタイプ）

> あなたを今夜の主役にする、来店記念AIポスター。

BARに来店したお客様の写真をもとに、来店記念のAIポスターを生成する Web アプリです。
画像生成は Google Gemini API を、Cloudflare Pages Function（`/functions/api/poster.js`）経由で呼び出します。
公開URL: https://akitosite.pages.dev/ai-poster/

## 技術スタック

- Next.js 15（App Router）
- TypeScript
- Tailwind CSS 3
- 状態管理は `useState` のみ（外部API / DB / ログインなし）

## 画面の流れ（6ステップ）

1. **トップ** … 何のアプリか一目で伝える入口
2. **写真アップロード** … ブラウザ内プレビューのみ（保存しない）／「デモ画像で進む」あり
3. **スタイル選択** … 4種のスタイルカードから1つ選択（ネオン枠で選択表示）
4. **名前・称号入力** … 名前／称号（プリセット＋自由入力）／雰囲気
5. **生成中** … ネオンリング＋プログレスバーで約2.2秒の疑似ローディング
6. **結果** … Instagramストーリー風の縦長ポスター（写真は半透明で反映）

## ディレクトリ構成

```
bar-ai-poster/
├─ app/
│  ├─ layout.tsx          # 全体レイアウト・背景ネオン・メタ情報
│  ├─ page.tsx            # ステップ遷移のオーケストレーター（useState）
│  └─ globals.css         # Tailwind + glassmorphism ユーティリティ
├─ components/
│  ├─ StepIndicator.tsx   # 進捗ステップ表示
│  ├─ GlassPanel.tsx      # 半透明ガラスカード（共通）
│  ├─ StartScreen.tsx     # 1. トップ
│  ├─ UploadScreen.tsx    # 2. 写真アップロード
│  ├─ StyleSelectScreen.tsx  # 3. スタイル選択
│  ├─ ProfileInputScreen.tsx # 4. 名前・称号入力
│  ├─ GeneratingScreen.tsx   # 5. 生成中（疑似ローディング）
│  ├─ ResultScreen.tsx       # 6. 結果（ボタン・訴求文・トースト）
│  └─ PosterPreview.tsx      # 結果ポスターカード本体
├─ lib/
│  ├─ posterStyles.ts     # 4スタイルのモックデータ（gradient / mockPrompt）
│  └─ titlePresets.ts     # 称号プリセット・雰囲気オプション
├─ types/
│  └─ poster.ts           # PosterStyle / PosterForm / Mood 型
└─ next.config.mjs        # 静的エクスポート設定（Cloudflare Pages 用）
```

## 起動方法

```bash
cd bar-ai-poster
npm install
npm run dev          # http://localhost:3000（開発）
```

本番（静的エクスポート）:

```bash
npm run build        # out/ に静的ファイルを出力

# akitosite の /ai-poster/ に反映するとき（リポジトリ直下で実行）
(cd bar-ai-poster && NEXT_BASE_PATH=/ai-poster npx next build) && rm -rf ai-poster && cp -r bar-ai-poster/out ai-poster
```

## スタイルを追加するには

`lib/posterStyles.ts` の `posterStyles` 配列に1件追加するだけです。
スタイル選択画面・結果ポスター・Prompt表示にすべて自動で反映されます。

```ts
{
  id: "cyberpunk-night",          // 一意なID
  name: "Cyberpunk Night",        // 英語名（カード見出し・ロゴ）
  jpName: "サイバーパンクの夜",     // 日本語名
  description: "電脳都市の主役風",  // 説明
  gradient: "linear-gradient(155deg, #0f0c29 0%, #302b63 50%, #24c6dc 100%)",
  mockPrompt: "A cyberpunk night portrait of the customer ...", // 将来API用
}
```

- 称号プリセット・雰囲気は `lib/titlePresets.ts` を編集。

## 画像生成の設定（Cloudflare）

Cloudflare ダッシュボード > Workers & Pages > akitosite > 設定 > 変数とシークレット（本番）に登録して再デプロイ。

| 名前 | 必須 | 内容 |
| --- | --- | --- |
| `GEMINI_API_KEY` | ✅ | Google AI Studio（https://aistudio.google.com/apikey）で発行。**シークレット**で登録 |
| `POSTER_PASSCODE` | 推奨 | 合言葉。設定すると知っている人だけ生成できる（ネット経由の使われすぎ・料金対策） |
| `GEMINI_IMAGE_MODEL` | 任意 | 既定は `gemini-3.1-flash-image` |

- 生成プロンプトは `functions/api/poster.js` の `STYLE_PROMPTS` / `MOOD_PROMPTS`（サーバー側で固定）。
- 名前・称号・日付は画像生成ではなく、画面上と保存時（`lib/composePoster.ts`）に重ねて描画。
- 写真はブラウザで長辺1024pxに縮小してから送信。サーバーには保存しない。
