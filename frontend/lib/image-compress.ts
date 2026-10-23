/**
 * Image processing & client-side compression utility for Caresago Vending Platform.
 * Converts uploaded images (JPG, PNG, GIF, BMP, SVG, WEBP) to highly optimized WebP Base64.
 *
 * Requirements:
 * - Strictly enforces < 500 KB source file limit to conserve storage and bandwidth.
 * - Standard recommended resolution: 300x300 px to 400x400 px (1:1 square aspect ratio).
 *   (50x50 px is too blurry for modern high-DPI displays and vending touchscreens).
 * - Offloads compression to the client browser (true distributed load balancing).
 * - Typical output WebP size: 10 KB to 25 KB with crystal-clear fidelity.
 */

export const MAX_IMAGE_SIZE_BYTES = 500 * 1024; // 500 KB limit

export interface CompressedImageResult {
  base64: string;
  originalSize: number;
  webpSize: number;
  width: number;
  height: number;
  savedPercentage: number;
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

export async function convertFileToWebPBase64(
  file: File,
  maxWidth = 400,
  maxHeight = 400,
  quality = 0.85
): Promise<CompressedImageResult> {
  // 1. Strict File Size Validation (< 500 KB)
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    const currentSizeKb = (file.size / 1024).toFixed(1);
    throw new Error(
      `File size (${currentSizeKb} KB) exceeds the maximum allowed 500 KB limit. Please choose an image smaller than 500 KB.`
    );
  }

  // 2. Validate MIME Type (support all standard images)
  const validTypes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/bmp',
    'image/svg+xml',
    'image/avif',
  ];
  if (file.type && !validTypes.includes(file.type.toLowerCase())) {
    throw new Error(
      `Unsupported image format (${file.type}). Supported formats: JPG, PNG, WEBP, GIF, BMP, SVG.`
    );
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        // Downscale while preserving aspect ratio if dimensions exceed bounds
        if (width > maxWidth || height > maxHeight) {
          if (width / height > maxWidth / maxHeight) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D context is not available in your browser.'));
          return;
        }

        // Draw image onto canvas with smooth interpolation
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        // Convert directly to modern WebP format
        const webpDataUrl = canvas.toDataURL('image/webp', quality);
        const head = 'data:image/webp;base64,';
        const webpSizeBytes = Math.round(((webpDataUrl.length - head.length) * 3) / 4);

        const savedPct =
          file.size > 0 ? Math.max(0, Math.round(((file.size - webpSizeBytes) / file.size) * 100)) : 0;

        resolve({
          base64: webpDataUrl,
          originalSize: file.size,
          webpSize: webpSizeBytes,
          width,
          height,
          savedPercentage: savedPct,
        });
      };
      img.onerror = () => reject(new Error('Failed to decode image. The file may be corrupted.'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}
