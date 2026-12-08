#!/usr/bin/env python3
"""Generate editable launch drafts for a site route. Writes to stdout only."""

import argparse
import json
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://akitosite.com"


def campaign_url(route, channel):
    query = urlencode({"utm_source": channel, "utm_medium": "organic_social", "utm_campaign": route.strip("/").replace("/", "_")})
    return f"{ORIGIN}{route}?{query}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("route", help="サイトマップ上のURLパス")
    parser.add_argument("--name", required=True, help="公開ページの表記")
    parser.add_argument("--task", required=True, help="ユーザーが解決したい事柄")
    parser.add_argument("--demo", required=True, help="画面で見せる具体的な操作")
    parser.add_argument("--result", required=True, help="画面で確認した結果")
    args = parser.parse_args()
    routes = json.loads((ROOT / "scripts/sitemap-routes.json").read_text(encoding="utf-8"))
    image = ROOT / args.route.strip("/") / "og.png"
    if args.route not in routes or not image.is_file():
        parser.error("サイトマップに登録されたURLと、そのディレクトリのog.pngが必要です。")

    print(f"""# {args.name} 紹介文案

ページ {ORIGIN}{args.route}
OGP {ORIGIN}{args.route}og.png

## サービス紹介

{args.task}ときに使える「{args.name}」。
{args.demo}。
画面例は「{args.result}」。

## X

{args.task}ときに。「{args.name}」で{args.demo}。
{campaign_url(args.route, 'x')}

## Instagram

{args.task}ときの一例。動画では「{args.name}」を開き、{args.demo}。
表示結果は「{args.result}」。プロフィールに掲載するURLの候補は下記。
{campaign_url(args.route, 'instagram')}

## TikTok

{args.task}とき、ここを確認。画面例は「{args.result}」。
プロフィールに掲載するURLの候補は下記。
{campaign_url(args.route, 'tiktok')}

## 紹介動画の構成案

| 時間 | 画面 | ナレーション・字幕案 |
|---|---|---|
| 0〜3秒 | 実画面の結果を大きく表示 | 「{args.result}」 |
| 3〜11秒 | 画面を固定して入力と操作を順に見せる | 「{args.demo}」 |
| 11〜15秒 | 結果に戻り、ツール名を表示 | 「{args.name}」 |
""")


if __name__ == "__main__":
    main()
