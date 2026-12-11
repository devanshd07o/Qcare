const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const MAX_INPUT_BYTES = 12 * 1024 * 1024;
const MAX_OUTPUT_DATA_URL_LENGTH = 550_000;

/**
 * Validates and compresses a handwritten report or prescription photo into a compact JPEG DataURL
 * safe for Neon PostgreSQL & SQLite persistence and mobile viewing.
 */
export async function compressClinicalImage(file: File): Promise<string> {
  if (!file || !ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please upload a JPG, PNG, or WebP photo.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Photo is too large (max 12 MB).');
  }

  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Invalid image file.'));
    image.src = rawUrl;
  });

  const maxDim = 1100;
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is unavailable in this browser.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let compressed = canvas.toDataURL('image/jpeg', 0.78);
  if (compressed.length > MAX_OUTPUT_DATA_URL_LENGTH) {
    compressed = canvas.toDataURL('image/jpeg', 0.58);
  }
  if (compressed.length > MAX_OUTPUT_DATA_URL_LENGTH) {
    throw new Error('Compressed photo is still too large. Please capture a clearer smaller crop.');
  }
  return compressed;
}

/**
 * Validates that an uploaded/stored handwritten photo is an allowed inline Base64 data URL.
 */
export function sanitizeClinicalImageUrl(src?: string | null): string | null {
  if (!src || typeof src !== 'string') return null;
  const trimmed = src.trim();
  return /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)
    ? trimmed
    : null;
}
