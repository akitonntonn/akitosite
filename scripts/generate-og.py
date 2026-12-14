#!/usr/bin/env python3
"""Render 1200 × 630 OGP images. Requires Pillow and a font with Japanese glyphs."""

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
PAGES = {
    "about": ("AKITO SAKAI", "酒井明人｜公式プロフィール"),
    "games": ("無料パーティーゲーム", "会話・サイコロ・カードで遊ぶ"),
    "media/party-games-one-phone": ("スマホ1台で遊べるゲーム3選", "2〜4人・道具なしのパーティーゲーム"),
    "media/chinchiro-rules": ("チンチロのルールと役一覧", "強い順・出目判定・点数で遊ぶ"),
    "media/party-host-guide": ("飲み会幹事の段取りガイド", "予約・会費・当日の進行・割り勘"),
    "media": ("記事・ガイド一覧", "遊び方・幹事の段取り・制作の記録"),
    "media/nonalcohol-party-games": ("飲まない人も楽しめるゲームの進め方", "罰ゲームの置き換えとパスの声かけ"),
    "media/ai-site-improvement-log": ("AIと進めた公式サイト改善の記録", "404・画像の軽量化・計測の整備"),
    "media/darts-beginner-rules": ("初めてのダーツ", "点数の数え方とカウントアップ・ゼロワン"),
    "media/first-time-bar-guide": ("初めてのバーの楽しみ方", "入り方・注文・会計の流れ"),
    "media/ai-website-checklist": ("AIでサイトを作るときの確認10項目", "公開前に人が見るチェックリスト"),
    "media/youtube-ai-disclosure": ("YouTubeのAI使用の開示", "必要な場合と不要な場合・Studioの設定"),
    "media/basketball-positions": ("バスケのポジション5つの役割", "PG・SG・SF・PF・Cの違い"),
    "media/nba-fiba-rules-difference": ("NBAとFIBAのルールの違い", "試合時間・3ポイント・ファウル"),
    "media/kpop-comeback-guide": ("K-POPの「カムバ」とは？", "意味とリリース日の追い方"),
    "media/kpop-glossary": ("K-POP用語集", "カムバ・マンネ・センイルなど16語"),
    "tools": ("便利ツール・学習アプリ", "勉強、暮らし、飲食店の仕事に"),
    "english": ("Ten a Day", "英単語と英会話フレーズをクイズで学習"),
    "diagnosis": ("無料の診断・相性テスト", "NBA・K-POP・二人の相性"),
    "business": ("事業・サービス一覧", "ホームページ制作・BAR・提携先への相談"),
    "tools/drink-cost": ("ドリンク原価計算機", "1杯の原価・原価率・売価を比較"),
    "tools/conversation-topics": ("会話ネタジェネレーター", "初対面・友達・集まりの雑談お題"),
    "tools/split-bill": ("割り勘計算機", "1円単位でぴったり・ドリンク代別"),
    "tools/team-split": ("ランダムチーム分け", "人数だけ・呼び名でも人数差1人以内"),
    "tools/party-budget": ("飲み会予算計算機", "会費の目安と欠席時の比較"),
    "tools/life-cost": ("人生時間換算シミュレーター", "サブスク・毎日出費を労働時間と未来価値に換算"),
    "tools/worth-buying": ("衝動買いジャッジ", "その買い物、何時間労働？1回あたり実質単価を判定"),
    "tools/commute-cost": ("職住近接 vs 郊外シミュレーター", "家賃差と通勤時間を時給換算して損益を比較"),
    "tools/reverse-planner": ("明日の逆算ボード", "到着時刻から出発・起床・就寝を逆算"),
    "tools/screen-time": ("スクリーンタイム人生換算", "スマホ時間と、毎日少し減らした場合の効果"),
    "tools/cook-vs-out": ("自炊 vs 外食・デリバリー", "食費と手間を時給換算して比較"),
    "tools/freelance-rate": ("フリーランス単価逆算機", "会社員の手取りから必要売上と請求単価を試算"),
    "tools/website-cost": ("ホームページ制作費用シミュレーター", "ページ数と修正回数から総額を試算"),
    "tools/tax-saving": ("節税シミュレーター", "iDeCo・ふるさと納税・青色申告でいくら減るか"),
    "tools/take-home": ("手取り計算機", "年収から社会保険料と税金を引いた手取り"),
    "tools/income-walls": ("年収の壁チェッカー", "扶養・住民税・所得税の壁まであといくら"),
    "tools/tax-return-check": ("確定申告チェッカー", "必要か・すると税金が戻るかを判定"),
    "media/spending-in-work-hours": ("その買い物は何時間分の労働？", "時給で考える出費の見直し方"),
    "media/commute-vs-rent": ("職場の近くか、郊外か", "通勤時間をお金に換算して家賃と比べる"),
    "media/screen-time-life-years": ("1日3時間のスマホは一生で何年分？", "スマホ時間の計算と無理なく減らす方法"),
    "media/cook-vs-eating-out": ("自炊と外食、得なのはどっち？", "料理の手間を時給で数えて比べる"),
    "media/freelance-rate-guide": ("会社員と同じ手取りに必要な単価は？", "フリーランスの売上と時間単価を逆算"),
    "web": ("AKT Web｜月額ホームページ制作", "サーバー・ドメイン・更新作業までまとめて"),
    "hininchi": ("10の力ジム", "非認知能力・思考力をゲームで鍛える"),
    "money-game": ("ぬけだせ！給料ぐらし", "お金の自由をめざすゲーム"),
    "privacy": ("プライバシーポリシー", "AKITO SAKAI 公式サイト"),
    "meicho": ("名著クイズ道場", "名著100冊の要点を4択クイズで学ぶ"),
    "papers": ("あっきーの論文ナビ", "心理学・脳科学の最新論文を猫のあっきーが解説"),
}


def generate(destination, title, subtitle, font):
    image = Image.new("RGB", (1200, 630), "#101014")
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((55, 55, 1145, 575), 30, fill="#fbfbf9")
    draw.rounded_rectangle((101, 101, 166, 166), 12, fill="#fdc800")
    ink = "#18243a"
    draw.text((134, 136), "AS", fill=ink, font=ImageFont.truetype(font, 26), anchor="mm")
    draw.text((185, 135), "AKITO SAKAI", fill=ink, font=ImageFont.truetype(font, 27), anchor="lm")
    title_font = ImageFont.truetype(font, 76)
    while draw.textlength(title, font=title_font) > 980:
        title_font = ImageFont.truetype(font, title_font.size - 2)
    draw.text((101, 290), title, fill=ink, font=title_font, anchor="lm")
    draw.text((104, 398), subtitle, fill=ink, font=ImageFont.truetype(font, 39), anchor="lm")
    draw.rectangle((103, 473, 247, 484), fill="#fdc800")
    image.save(destination, optimize=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--font", required=True)
    args = parser.parse_args()
    for route, (title, subtitle) in PAGES.items():
        generate(ROOT / route / "og.png", title, subtitle, args.font)
