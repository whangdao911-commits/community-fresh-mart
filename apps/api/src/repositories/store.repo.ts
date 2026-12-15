import type { BannerLinkType } from '@fresh/shared';

export interface StoreSettingsRow {
  id: number;
  store_name: string;
  store_address: string;
  store_phone: string;
  store_whatsapp: string | null;
  open_time: string;
  close_time: string;
  base_delivery_fee_cents: number;
  free_delivery_enabled: number;
  free_delivery_threshold_cents: number;
  delivery_scope_desc: string | null;
  points_per_yuan: number;
  updated_at: string;
}

export interface BannerRow {
  id: number;
  title: string;
  image_url: string;
  link_type: BannerLinkType;
  link_target_id: number | null;
  link_url: string | null;
  sort_order: number;
  is_active: number;
}

export interface AnnouncementRow {
  id: number;
  content: string;
  sort_order: number;
  is_active: number;
}

export class StoreRepository {
  constructor(private readonly db: D1Database) {}

  async getSettings(): Promise<StoreSettingsRow | null> {
    return this.db
      .prepare('SELECT * FROM store_settings WHERE id = 1')
      .first<StoreSettingsRow>();
  }

  async listActiveBanners(): Promise<BannerRow[]> {
    const res = await this.db
      .prepare(
        'SELECT id, title, image_url, link_type, link_target_id, link_url, sort_order, is_active FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id ASC',
      )
      .all<BannerRow>();
    return res.results;
  }

  async listActiveAnnouncements(): Promise<AnnouncementRow[]> {
    const res = await this.db
      .prepare(
        'SELECT id, content, sort_order, is_active FROM announcements WHERE is_active = 1 ORDER BY sort_order ASC, id ASC',
      )
      .all<AnnouncementRow>();
    return res.results;
  }
}
