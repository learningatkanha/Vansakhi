/**
 * On-device photo check. A small model (NSFWJS, about 4 MB) runs in the browser; the photo never leaves the
 * phone for this. Explicit photos are uploaded but held for the admin. If the model can't load (old phone,
 * slow network), the check is skipped and the upload goes ahead; the Report button is the backstop.
 */
import type { NSFWJS } from "nsfwjs";

const THRESHOLD = 0.6; // Porn + Hentai together
const LOAD_WAIT_MS = 20_000;
let modelPromise: Promise<NSFWJS | null> | null = null;

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);
}

/** Starts loading the model in the background (call when a page with uploads opens). */
export function preloadPhotoCheck(): Promise<NSFWJS | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  modelPromise ??= (async () => {
    try {
      const tf = await import("@tensorflow/tfjs");
      tf.enableProdMode();
      const { load } = await import("nsfwjs");
      return await load("MobileNetV2");
    } catch (e) {
      console.warn("photo check unavailable:", e);
      return null;
    }
  })();
  return modelPromise;
}

/** True when the photo looks explicit. False when it looks fine or can't be checked. */
export async function looksExplicit(photo: Blob): Promise<boolean> {
  if (!photo.type.startsWith("image/")) return false;
  const model = await withTimeout(preloadPhotoCheck(), LOAD_WAIT_MS, null);
  if (!model) return false;
  try {
    const bitmap = await createImageBitmap(photo);
    const size = 224;
    const scale = size / Math.max(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const predictions = await model.classify(canvas, 5);
    const score = predictions.filter((p) => p.className === "Porn" || p.className === "Hentai").reduce((s, p) => s + p.probability, 0);
    return score >= THRESHOLD;
  } catch (e) {
    console.warn("photo check skipped:", e);
    return false;
  }
}
