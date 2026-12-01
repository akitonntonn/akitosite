import type { PosterForm } from "@/types/poster";

interface PosterPreviewProps {
  form: PosterForm;
  /** 来店記念日（表示用 例：2026.07.01） */
  dateLabel: string;
}

/**
 * Instagramストーリー風の縦長ポスターカード。
 * AIの生成画像を背景に、名前・称号・日付を重ねる。
 * 保存用の画像は lib/composePoster.ts が同じレイアウトで描く。
 */
export default function PosterPreview({ form, dateLabel }: PosterPreviewProps) {
  const gradient =
    form.selectedStyle?.gradient ??
    "linear-gradient(155deg, #0b1020 0%, #4c1d95 45%, #2563eb 100%)";

  return (
    <div
      className="relative aspect-[9/16] w-full overflow-hidden rounded-[28px] border border-white/15 shadow-[0_20px_60px_rgba(0,0,0,0.6)]"
      style={{ background: gradient }}
    >
      {form.generatedImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={form.generatedImage}
          alt={`${form.nickname || "あなた"}のAIポスター`}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}

      {/* 上下の暗いグラデーション（文字を読みやすく） */}
      <div className="absolute inset-x-0 top-0 h-[14%] bg-gradient-to-b from-black/55 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-[45%] bg-gradient-to-b from-transparent to-black/85" />

      <div className="relative flex h-full flex-col text-center text-white">
        {/* 上部：ロゴ */}
        <div className="pt-[5%]">
          <p className="text-[11px] font-semibold tracking-[0.35em] text-white/90">BAR &amp; ~AND~</p>
          <p className="mt-1 text-[8px] tracking-[0.3em] text-white/60">SHINSAIBASHI · OSAKA</p>
        </div>

        {/* 下部：名前・称号・日付 */}
        <div className="mt-auto px-6 pb-[7%]">
          <p className="text-[9px] font-semibold tracking-[0.35em] text-white/70">TONIGHT&apos;S STAR</p>
          <h3 className="mt-2 break-words text-4xl font-black leading-none neon-text">
            {form.nickname || "YOU"}
          </h3>
          <p className="mx-auto mt-4 w-fit max-w-full rounded-full border border-white/35 bg-black/45 px-4 py-1.5 text-sm font-bold">
            {form.title || "今夜の主人公"}
          </p>
          <div className="mx-auto mt-5 h-px w-16 bg-white/30" />
          <p className="mt-3 text-sm font-semibold tracking-[0.3em]">{dateLabel}</p>
          <p className="mt-1 text-[9px] uppercase tracking-[0.3em] text-white/55">
            {form.selectedStyle?.name ?? ""}
          </p>
        </div>
      </div>
    </div>
  );
}
