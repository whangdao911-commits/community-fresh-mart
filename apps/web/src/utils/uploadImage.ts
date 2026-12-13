import type { ApiResponse } from '@fresh/shared';
import { getAdminToken } from '../stores/admin';

export interface UploadImageResult {
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
}

async function compressImageFile(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality: number,
): Promise<{ blob: Blob; filename: string }> {
  // SVG 或小型 GIF 直接原樣上傳，保留向量/動圖特性
  if ((file.type === 'image/svg+xml' || file.type === 'image/gif') && file.size <= 900_000) {
    return { blob: file, filename: file.name || 'image' };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('圖片讀取失敗，請確認檔案未損壞'));
      el.src = objectUrl;
    });

    let targetW = img.naturalWidth || img.width;
    let targetH = img.naturalHeight || img.height;
    const ratio = Math.min(1, maxWidth / targetW, maxHeight / targetH);
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { blob: file, filename: file.name || 'image.jpg' };
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // 優先 WebP（體積小清晰度高），不支援則自動回退 JPEG
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (b) => {
          if (b && b.type === 'image/webp') {
            resolve(b);
          } else {
            canvas.toBlob((jpg) => resolve(jpg), 'image/jpeg', quality);
          }
        },
        'image/webp',
        quality,
      );
    });

    if (!blob) {
      return { blob: file, filename: file.name || 'image.jpg' };
    }
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return { blob, filename: `upload.${ext}` };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadLocalImage(
  file: File,
  options: { maxWidth?: number; maxHeight?: number; quality?: number } = {},
): Promise<UploadImageResult> {
  const { maxWidth = 960, maxHeight = 960, quality = 0.84 } = options;
  const { blob, filename } = await compressImageFile(file, maxWidth, maxHeight, quality);

  const form = new FormData();
  form.append('file', blob, filename);

  const token = getAdminToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch('/api/v1/admin/uploads/image', {
    method: 'POST',
    headers,
    body: form,
  });

  const json = (await res.json().catch(() => null)) as ApiResponse<UploadImageResult> | null;
  if (!res.ok || !json || json.code !== 'OK') {
    throw new Error(json?.message ?? `圖片上傳失敗 (${res.status})`);
  }
  return json.data;
}
