import type { PosterForm } from "@/types/poster";

/** 生成APIのURL（Cloudflare Pages Function。サイト直下の /api/poster） */
const API_URL = process.env.NEXT_PUBLIC_POSTER_API ?? "/api/poster";
const PASSCODE_KEY = "bar-ai-poster:passcode";

export class PosterApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/** 写真を長辺 maxSize px の JPEG に縮小（送信量と生成コストを抑える） */
export function resizeImage(dataUrl: string, maxSize = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("canvas"));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", 0.88));
    };
    img.onerror = () => reject(new PosterApiError("bad_image", "写真を読み込めませんでした"));
    img.src = dataUrl;
  });
}

export function getSavedPasscode(): string {
  try {
    return sessionStorage.getItem(PASSCODE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function savePasscode(code: string) {
  try {
    sessionStorage.setItem(PASSCODE_KEY, code);
  } catch {
    /* 保存できなくても続行 */
  }
}

/** ポスター背景をAIで生成し、Data URL を返す */
export async function generatePoster(
  form: PosterForm,
  passcode: string,
  signal?: AbortSignal,
): Promise<string> {
  if (!form.selectedStyle) throw new PosterApiError("bad_style", "スタイルを選んでください");

  const image = form.imagePreview ? await resizeImage(form.imagePreview) : null;

  let res: Response;
  try {
    res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        styleId: form.selectedStyle.id,
        mood: form.mood,
        image,
        passcode,
      }),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new PosterApiError("network", "通信できませんでした。電波の良い場所でもう一度お試しください");
  }

  const data = (await res.json().catch(() => ({}))) as {
    image?: string;
    error?: string;
    message?: string;
  };
  if (!res.ok || !data.image) {
    throw new PosterApiError(
      data.error ?? "unknown",
      data.message ?? "画像の生成に失敗しました。もう一度お試しください",
    );
  }
  return data.image;
}
