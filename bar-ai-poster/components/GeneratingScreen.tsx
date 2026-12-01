"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import GlassPanel from "./GlassPanel";
import { generatePoster, getSavedPasscode, PosterApiError, savePasscode } from "@/lib/api";
import type { PosterForm } from "@/types/poster";

interface GeneratingScreenProps {
  form: PosterForm;
  /** 生成が完了したら画像（Data URL）を渡して呼ばれる */
  onDone: (image: string) => void;
  /** 入力画面に戻る */
  onBack: () => void;
}

const MESSAGES = [
  "写真の雰囲気を読み取り中",
  "BAR & の世界観を反映中",
  "光と色を調整しています",
  "ポスターを仕上げています",
];

type Status =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "passcode"; message?: string };

/**
 * 5. 生成中画面
 * /api/poster を呼び出してAIでポスター背景を生成する（10〜30秒程度）。
 */
export default function GeneratingScreen({ form, onDone, onBack }: GeneratingScreenProps) {
  const [status, setStatus] = useState<Status>({ kind: "loading" });
  const [messageIndex, setMessageIndex] = useState(0);
  const [passcode, setPasscode] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(
    async (code: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setStatus({ kind: "loading" });
      setMessageIndex(0);
      try {
        const image = await generatePoster(form, code, controller.signal);
        if (code) savePasscode(code);
        onDone(image);
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        if (e instanceof PosterApiError && e.code === "passcode_required") {
          setStatus({ kind: "passcode", message: code ? "合言葉が違います" : undefined });
          return;
        }
        setStatus({ kind: "error", message: (e as Error).message });
      }
    },
    [form, onDone],
  );

  // 初回に自動で生成開始
  useEffect(() => {
    run(getSavedPasscode());
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 待ち時間のメッセージ切り替え
  useEffect(() => {
    if (status.kind !== "loading") return;
    const interval = setInterval(() => {
      setMessageIndex((i) => (i + 1 < MESSAGES.length ? i + 1 : i));
    }, 4000);
    return () => clearInterval(interval);
  }, [status.kind]);

  if (status.kind === "passcode") {
    return (
      <div className="flex flex-1 animate-fade-up flex-col items-center justify-center">
        <GlassPanel className="w-full px-6 py-8 text-center">
          <p className="text-2xl">🔑</p>
          <h2 className="mt-2 text-lg font-bold text-white">合言葉を入力してください</h2>
          <p className="mt-2 text-xs text-white/60">店内でスタッフにお尋ねください</p>
          <form
            className="mt-5 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (passcode.trim()) run(passcode.trim());
            }}
          >
            <input
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              autoFocus
              className="w-full rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-center text-base text-white outline-none focus:border-neon-purple/70"
              placeholder="合言葉"
            />
            {status.message && <p className="text-xs text-neon-rose">{status.message}</p>}
            <button
              type="submit"
              disabled={!passcode.trim()}
              className="btn-neon w-full rounded-2xl py-3.5 text-sm font-bold text-white"
            >
              生成する
            </button>
          </form>
        </GlassPanel>
        <button onClick={onBack} className="mt-5 text-xs text-white/50 underline underline-offset-4">
          ← 入力に戻る
        </button>
      </div>
    );
  }

  if (status.kind === "error") {
    return (
      <div className="flex flex-1 animate-fade-up flex-col items-center justify-center">
        <GlassPanel className="w-full px-6 py-8 text-center">
          <p className="text-2xl">😵</p>
          <h2 className="mt-2 text-lg font-bold text-white">うまく作れませんでした</h2>
          <p className="mt-2 text-xs leading-relaxed text-white/65">{status.message}</p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <button onClick={onBack} className="btn-glass rounded-2xl py-3 text-sm font-medium text-white">
              ← 戻る
            </button>
            <button
              onClick={() => run(getSavedPasscode())}
              className="btn-neon rounded-2xl py-3 text-sm font-bold text-white"
            >
              もう一度
            </button>
          </div>
        </GlassPanel>
      </div>
    );
  }

  return (
    <div className="flex flex-1 animate-fade-up flex-col items-center justify-center">
      <GlassPanel className="w-full px-6 py-10 text-center">
        {/* 回転するネオンリング */}
        <div className="relative mx-auto mb-8 h-28 w-28">
          <div className="absolute inset-0 rounded-full border-2 border-white/10" />
          <div className="absolute inset-0 animate-spin-slow rounded-full border-2 border-transparent border-t-neon-pink border-r-neon-purple shadow-neon" />
          <div className="absolute inset-2 animate-spin-slower rounded-full border-2 border-transparent border-b-neon-blue border-l-neon-sky" />
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-2xl animate-pulse-glow">✨</span>
          </div>
        </div>

        <h2 className="text-lg font-bold text-white neon-text">AIが今夜の一枚を生成中...</h2>

        <p key={messageIndex} className="mt-3 animate-fade-up text-sm text-white/70">
          {MESSAGES[messageIndex]}
        </p>

        {/* 光るバー（実際の進捗ではなく待機中の演出） */}
        <div className="mt-7 h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div key={status.kind} className="shimmer-bar h-full animate-progress-slow rounded-full" />
        </div>
      </GlassPanel>

      <p className="mt-6 text-[11px] text-white/40">20〜30秒ほどかかります。画面を閉じずにお待ちください</p>
    </div>
  );
}
