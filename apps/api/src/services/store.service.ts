import type { HomePayloadDto, StoreSettingsDto } from '@fresh/shared';
import { AppError } from '../lib/errors';
import { getStoreTimeStatus } from '../lib/time';
import { StoreRepository } from '../repositories/store.repo';
import { CatalogService } from './catalog.service';

export class StoreService {
  private readonly storeRepo: StoreRepository;
  private readonly catalogService: CatalogService;

  constructor(
    db: D1Database,
    private readonly timezoneOffsetMinutes: number,
  ) {
    this.storeRepo = new StoreRepository(db);
    this.catalogService = new CatalogService(db);
  }

  async getPublicSettings(): Promise<StoreSettingsDto> {
    const row = await this.storeRepo.getSettings();
    if (!row) {
      throw new AppError(500, 'INTERNAL_ERROR', '门店配置尚未初始化，请先执行种子数据脚本');
    }
    const timeStatus = getStoreTimeStatus(
      row.open_time,
      row.close_time,
      this.timezoneOffsetMinutes,
    );
    return {
      storeName: row.store_name,
      storeAddress: row.store_address,
      storePhone: row.store_phone,
      storeWhatsapp: row.store_whatsapp ?? null,
      openTime: row.open_time,
      closeTime: row.close_time,
      baseDeliveryFeeCents: row.base_delivery_fee_cents,
      freeDeliveryEnabled: row.free_delivery_enabled === 1,
      freeDeliveryThresholdCents: row.free_delivery_threshold_cents,
      deliveryScopeDesc: row.delivery_scope_desc,
      pointsPerYuan: row.points_per_yuan,
      isWithinBusinessHours: timeStatus.isWithinBusinessHours,
      currentLocalTime: timeStatus.currentLocalTime,
    };
  }

  async getHomePayload(): Promise<HomePayloadDto> {
    const [store, bannerRows, announcementRows, categories, featured] = await Promise.all([
      this.getPublicSettings(),
      this.storeRepo.listActiveBanners(),
      this.storeRepo.listActiveAnnouncements(),
      this.catalogService.listHomeCategories(10),
      this.catalogService.listProducts({ sort: 'default', page: 1, pageSize: 12 }),
    ]);

    return {
      store,
      banners: bannerRows.map((b) => ({
        id: b.id,
        title: b.title,
        imageUrl: b.image_url,
        linkType: b.link_type,
        linkTargetId: b.link_target_id,
        linkUrl: b.link_url ?? null,
        sortOrder: b.sort_order,
        isActive: b.is_active === 1,
      })),
      announcements: announcementRows.map((a) => ({
        id: a.id,
        content: a.content,
        sortOrder: a.sort_order,
        isActive: a.is_active === 1,
      })),
      categories,
      featuredProducts: featured.items,
    };
  }
}
