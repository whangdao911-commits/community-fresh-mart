import { AppError } from '../lib/errors';
import { nowIso } from '../lib/time';
import { UploadRepository } from '../repositories/upload.repo';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

// 单张上限 1.2 MB（前端会自动压缩至 ~100KB，避免触及 D1 单行上限）
const MAX_IMAGE_BYTES = 1_258_291;

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export class UploadService {
  private readonly repo: UploadRepository;

  constructor(db: D1Database) {
    this.repo = new UploadRepository(db);
  }

  async uploadImageBytes(
    bytes: Uint8Array,
    mimeType: string,
    adminId: number,
  ): Promise<{ id: string; url: string; mimeType: string; sizeBytes: number }> {
    const normalizedMime = mimeType.toLowerCase().split(';')[0].trim();
    if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
      throw new AppError(400, 'VALIDATION_ERROR', '仅支援上传 JPG、PNG、WebP、GIF 或 SVG 图片');
    }
    if (bytes.byteLength <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', '图片内容不能为空');
    }
    if (bytes.byteLength > MAX_IMAGE_BYTES) {
      throw new AppError(400, 'VALIDATION_ERROR', '单张图片压缩后不可超过 1.2 MB，请更换较小图片');
    }

    const id = `img_${crypto.randomUUID().replace(/-/g, '')}`;
    const dataBase64 = bytesToBase64(bytes);

    await this.repo.saveImage({
      id,
      mimeType: normalizedMime,
      dataBase64,
      sizeBytes: bytes.byteLength,
      uploadedBy: adminId,
      now: nowIso(),
    });

    return {
      id,
      url: `/api/v1/uploads/${id}`,
      mimeType: normalizedMime,
      sizeBytes: bytes.byteLength,
    };
  }

  async uploadImageDataUrl(
    dataUrl: string,
    adminId: number,
  ): Promise<{ id: string; url: string; mimeType: string; sizeBytes: number }> {
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
    if (!match) {
      throw new AppError(400, 'VALIDATION_ERROR', '图片 DataURL 格式无效');
    }
    const [, mimeType, b64] = match;
    const bytes = base64ToBytes(b64);
    return this.uploadImageBytes(bytes, mimeType, adminId);
  }

  async getImageBinary(id: string): Promise<{ bytes: Uint8Array; mimeType: string }> {
    if (!/^img_[a-f0-9]{32}$/.test(id)) {
      throw new AppError(404, 'NOT_FOUND', '图片不存在');
    }
    const row = await this.repo.findImageById(id);
    if (!row) {
      throw new AppError(404, 'NOT_FOUND', '图片不存在');
    }
    return {
      bytes: base64ToBytes(row.data_base64),
      mimeType: row.mime_type,
    };
  }
}
