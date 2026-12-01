import type { PosterForm } from "@/types/poster";

const W = 1080;
const H = 1920;
const FONT = "'Hiragino Kaku Gothic ProN', 'Noto Sans JP', 'Yu Gothic', Meiryo, sans-serif";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** 文字が幅に収まるようにフォントサイズを下げる */
function fitText(ctx: CanvasRenderingContext2D, text: string, weight: string, size: number, maxWidth: number) {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px ${FONT}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    s -= 4;
  } while (s > 24);
}

/**
 * 生成画像に名前・称号・日付を重ねて、保存用の 1080x1920 PNG を作る。
 * 画面の PosterPreview と同じレイアウト。
 */
export async function composePoster(form: PosterForm, dateLabel: string): Promise<Blob> {
  if (!form.generatedImage) throw new Error("no image");
  const img = await loadImage(form.generatedImage);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");

  // 背景（cover）
  const scale = Math.max(W / img.width, H / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

  // 上下の暗いグラデーション（文字を読みやすく）
  const top = ctx.createLinearGradient(0, 0, 0, 260);
  top.addColorStop(0, "rgba(0,0,0,0.55)");
  top.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, 260);

  const bottom = ctx.createLinearGradient(0, H * 0.55, 0, H);
  bottom.addColorStop(0, "rgba(0,0,0,0)");
  bottom.addColorStop(1, "rgba(0,0,0,0.85)");
  ctx.fillStyle = bottom;
  ctx.fillRect(0, H * 0.55, W, H * 0.45);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // 上部ロゴ
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.font = `600 30px ${FONT}`;
  ctx.letterSpacing = "10px";
  ctx.fillText("BAR & ~AND~", W / 2, 110);
  ctx.font = `500 22px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.fillText("SHINSAIBASHI · OSAKA", W / 2, 152);
  ctx.letterSpacing = "0px";

  // TONIGHT'S STAR
  let y = H - 520;
  ctx.font = `600 26px ${FONT}`;
  ctx.letterSpacing = "8px";
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText("TONIGHT'S STAR", W / 2, y);
  ctx.letterSpacing = "0px";

  // 名前（ネオン風の光）
  y += 130;
  const name = form.nickname || "YOU";
  fitText(ctx, name, "900", 130, W - 140);
  ctx.shadowColor = "rgba(192,132,252,0.9)";
  ctx.shadowBlur = 36;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(name, W / 2, y);
  ctx.shadowBlur = 0;

  // 称号（ピル）
  y += 100;
  const title = form.title || "今夜の主人公";
  fitText(ctx, title, "700", 44, W - 260);
  const tw = ctx.measureText(title).width + 80;
  const th = 84;
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(W / 2 - tw / 2, y - th / 2 - 14, tw, th, th / 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(title, W / 2, y + 2);

  // 区切り線と日付
  y += 120;
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.fillRect(W / 2 - 90, y, 180, 2);
  y += 60;
  ctx.font = `600 34px ${FONT}`;
  ctx.letterSpacing = "8px";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(dateLabel, W / 2, y);
  y += 48;
  ctx.font = `500 22px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillText(form.selectedStyle?.name.toUpperCase() ?? "", W / 2, y);
  ctx.letterSpacing = "0px";

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/png"),
  );
}
