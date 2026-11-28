/**
 * Client-side image resize & compression utility so uploaded photos always fit
 * comfortably within Firestore's 1MB document limit and `firestore.rules` avatarUrl cap.
 */

export interface CompressImageOptions {
  /** Maximum width or height in pixels (default: 640) */
  maxDimension?: number;
  /** Target maximum Data URL string length in characters (default: 420_000, ~310KB binary) */
  maxDataUrlLength?: number;
  /** Maximum raw input file size allowed in bytes (default: 10MB) */
  maxInputBytes?: number;
}

const DEFAULT_MAX_DIMENSION = 640;
const DEFAULT_MAX_DATA_URL_LENGTH = 420_000;
const HARD_MAX_DATA_URL_LENGTH = 850_000;
const DEFAULT_MAX_INPUT_BYTES = 10 * 1024 * 1024;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function encodeCanvas(
  img: HTMLImageElement,
  width: number,
  height: number,
  quality: number
): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar Canvas.');
  }

  // Fill light neutral background before drawing so transparent PNGs compress cleanly as JPEG if needed
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // Prefer WebP if supported, otherwise fall back to JPEG
  const webp = canvas.toDataURL('image/webp', quality);
  const jpeg = canvas.toDataURL('image/jpeg', quality);
  if (webp.startsWith('data:image/webp') && webp.length <= jpeg.length) {
    return webp;
  }
  return jpeg;
}

export async function compressImageFile(
  file: File,
  options: CompressImageOptions = {}
): Promise<string> {
  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const maxDataUrlLength = Math.min(
    options.maxDataUrlLength ?? DEFAULT_MAX_DATA_URL_LENGTH,
    HARD_MAX_DATA_URL_LENGTH
  );
  const maxInputBytes = options.maxInputBytes ?? DEFAULT_MAX_INPUT_BYTES;

  if (!file.type.startsWith('image/')) {
    throw new Error('Pilih file gambar valid (JPG, PNG, atau WebP).');
  }

  if (file.size > maxInputBytes) {
    const maxMb = Math.round(maxInputBytes / (1024 * 1024));
    throw new Error(`Ukuran file terlalu besar (maksimal ${maxMb}MB).`);
  }

  let objectUrl: string | null = null;
  try {
    const src =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? (objectUrl = URL.createObjectURL(file))
        : await readFileAsDataUrl(file);

    const img = await loadImageElement(src);
    const naturalW = img.naturalWidth || img.width || maxDimension;
    const naturalH = img.naturalHeight || img.height || maxDimension;

    const initialScale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
    let width = Math.max(1, Math.round(naturalW * initialScale));
    let height = Math.max(1, Math.round(naturalH * initialScale));

    const qualities = [0.82, 0.72, 0.62, 0.5, 0.4];
    let bestDataUrl = '';

    for (let shrinkAttempt = 0; shrinkAttempt < 3; shrinkAttempt++) {
      for (const quality of qualities) {
        const candidate = encodeCanvas(img, width, height, quality);
        bestDataUrl = candidate;
        if (candidate.length <= maxDataUrlLength) {
          return candidate;
        }
      }
      // Still above target length: scale dimensions down by 25% and retry
      width = Math.max(120, Math.round(width * 0.75));
      height = Math.max(120, Math.round(height * 0.75));
    }

    if (bestDataUrl && bestDataUrl.length <= HARD_MAX_DATA_URL_LENGTH) {
      return bestDataUrl;
    }

    throw new Error(
      'Foto masih terlalu besar setelah dikompresi. Gunakan foto beresolusi lebih kecil.'
    );
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
