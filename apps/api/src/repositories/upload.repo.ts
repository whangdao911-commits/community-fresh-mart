export interface UploadedImageRow {
  id: string;
  mime_type: string;
  data_base64: string;
  size_bytes: number;
  uploaded_by: number | null;
  created_at: string;
}

export class UploadRepository {
  constructor(private readonly db: D1Database) {}

  async saveImage(input: {
    id: string;
    mimeType: string;
    dataBase64: string;
    sizeBytes: number;
    uploadedBy: number | null;
    now: string;
  }): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO uploaded_images (id, mime_type, data_base64, size_bytes, uploaded_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        input.id,
        input.mimeType,
        input.dataBase64,
        input.sizeBytes,
        input.uploadedBy,
        input.now,
      )
      .run();
  }

  async findImageById(id: string): Promise<UploadedImageRow | null> {
    return this.db
      .prepare('SELECT id, mime_type, data_base64, size_bytes, uploaded_by, created_at FROM uploaded_images WHERE id = ?')
      .bind(id)
      .first<UploadedImageRow>();
  }
}
