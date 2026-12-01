"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import PosterPreview from "./PosterPreview";
import { composePoster } from "@/lib/composePoster";
import type { PosterForm } from "@/types/poster";

interface ResultScreenProps {
  form: PosterForm;
  dateLabel: string;
  /** 最初から作り直す */
  onRestart: () => void;
  /** スタイル選択に戻る */
  onChangeStyle: () => void;
}

/**
 * 6. 結果画面
 * 生成したポスターを表示し、保存・シェアできる。
 */
export default function ResultScreen({ form, dateLabel, onRestart, onChangeStyle }: ResultScreenProps) {
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // ポータル用（静的エクスポート時の SSR を避けるためマウント後に有効化）
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 2400);
  }

  const fileName = `bar-and-poster-${dateLabel.replace(/\./g, "")}.png`;

  /** スマホは共有シート（「画像を保存」やInstagramへ）、PCはダウンロード */
  async function handleSave() {
    if (busy) return;
    setBusy(true);
    try {
      const blob = await composePoster(form, dateLabel);
      const file = new File([blob], fileName, { type: "image/png" });

      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "BAR & ~and~ AI Poster" });
          return;
        } catch (e) {
          if ((e as Error).name === "AbortError") return; // 共有シートを閉じただけ
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      showToast("画像を保存しました");
    } catch {
      showToast("保存できませんでした。画像を長押しして保存してください");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-1 animate-fade-up flex-col">
      <header className="mb-4 text-center">
        <h2 className="text-xl font-bold text-white neon-text">今夜の1枚が完成しました</h2>
        <p className="mt-2 text-xs text-white/60">保存してストーリーに載せてみてください</p>
      </header>

      <PosterPreview form={form} dateLabel={dateLabel} />

      <div className="mt-5 space-y-3">
        <button
          onClick={handleSave}
          disabled={busy}
          className="btn-neon w-full rounded-2xl py-4 text-base font-bold text-white"
        >
          {busy ? "準備中..." : "画像を保存・シェアする"}
        </button>
        <div className="grid grid-cols-2 gap-3">
          <button onClick={onChangeStyle} className="btn-glass rounded-2xl py-3.5 text-sm font-semibold text-white">
            別スタイルで作る
          </button>
          <button onClick={onRestart} className="btn-glass rounded-2xl py-3.5 text-sm font-semibold text-white">
            最初から作る
          </button>
        </div>
      </div>

      <p className="mt-4 text-center text-[10px] leading-relaxed text-white/45">
        投稿するときは @bar.and_ をタグ付けしてくれたらうれしいです
      </p>

      {mounted &&
        toast &&
        createPortal(
          <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-6">
            <div className="animate-fade-up rounded-full border border-neon-purple/60 bg-[#12081f]/95 px-5 py-3 text-sm font-semibold text-white shadow-neon backdrop-blur-xl">
              {toast}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
