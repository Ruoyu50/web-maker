import { createId, type Asset } from '@mg/schema';

/** Longest side after import. Large enough for a full-HD stage. */
export const MAX_IMAGE_SIDE = 2400;
const QUALITY = 0.85;

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image'));
    img.src = src;
  });
}

const bytesOf = (dataUrl: string) => Math.round(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);

/**
 * Turn a dropped/picked file into an inline asset. Raster images are downscaled to
 * MAX_IMAGE_SIDE and re-encoded (JPEG for JPEGs, WebP otherwise, PNG where the browser
 * can't encode WebP); the original is kept if re-encoding would make it bigger.
 * SVGs are kept as-is.
 */
export async function importImageFile(file: File): Promise<Asset> {
  const original = await readAsDataUrl(file);
  const img = await loadImage(original);
  const name = file.name.replace(/\.[^.]+$/, '') || 'Image';
  const base = { id: createId('asset'), name, kind: 'image' as const };

  if (file.type === 'image/svg+xml') {
    return { ...base, mime: file.type, dataUrl: original, width: img.naturalWidth || 300, height: img.naturalHeight || 150, bytes: file.size };
  }

  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.round(img.naturalWidth * scale);
  const height = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(img, 0, 0, width, height);

  const wanted = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
  let encoded = canvas.toDataURL(wanted, QUALITY);
  if (!encoded.startsWith(`data:${wanted}`)) encoded = canvas.toDataURL('image/png');

  const useOriginal = scale === 1 && bytesOf(original) <= bytesOf(encoded);
  const dataUrl = useOriginal ? original : encoded;
  const mime = dataUrl.slice(5, dataUrl.indexOf(';'));
  return { ...base, mime, dataUrl, width, height, bytes: bytesOf(dataUrl) };
}

export async function importImageFiles(files: Iterable<File>): Promise<Asset[]> {
  const images = [...files].filter((f) => f.type.startsWith('image/'));
  const results = await Promise.allSettled(images.map(importImageFile));
  return results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
}
