import type { CartItemDto, CartSummaryDto } from '@fresh/shared';
import { AppError } from '../lib/errors';
import { nowIso } from '../lib/time';
import { CartRepository } from '../repositories/cart.repo';
import { CatalogRepository } from '../repositories/catalog.repo';
import { StoreRepository } from '../repositories/store.repo';
import { RiskService } from './risk.service';

export class CartService {
  private readonly cartRepo: CartRepository;
  private readonly catalogRepo: CatalogRepository;
  private readonly storeRepo: StoreRepository;
  private readonly riskService: RiskService;

  constructor(db: D1Database) {
    this.cartRepo = new CartRepository(db);
    this.catalogRepo = new CatalogRepository(db);
    this.storeRepo = new StoreRepository(db);
    this.riskService = new RiskService(db);
  }

  async getCartSummary(customerId: number): Promise<CartSummaryDto> {
    const [rows, settings] = await Promise.all([
      this.cartRepo.listCartItems(customerId),
      this.storeRepo.getSettings(),
    ]);

    const items: CartItemDto[] = rows.map((r) => {
      let unavailableReason: string | null = null;
      if (r.product_deleted_at || r.product_status !== 'ON_SALE' || r.sku_is_active !== 1) {
        unavailableReason = '商品已下架';
      } else if (r.stock <= 0) {
        unavailableReason = '已售罄';
      } else if (r.quantity > r.stock) {
        unavailableReason = `仅剩 ${r.stock} 件`;
      }

      const isAvailable = unavailableReason === null;
      return {
        id: r.id,
        skuId: r.sku_id,
        productId: r.product_id,
        productName: r.product_name,
        specName: r.spec_name,
        coverImage: r.cover_image,
        priceCents: r.price_cents,
        originalPriceCents: r.original_price_cents,
        quantity: r.quantity,
        isSelected: r.is_selected === 1 && isAvailable,
        availableStock: r.stock,
        isAvailable,
        unavailableReason,
        subtotalCents: r.price_cents * r.quantity,
      };
    });

    const selectedItems = items.filter((i) => i.isSelected && i.isAvailable);
    const selectedCount = selectedItems.reduce((sum, i) => sum + i.quantity, 0);
    const selectedTotalCents = selectedItems.reduce((sum, i) => sum + i.subtotalCents, 0);

    const baseDeliveryFeeCents = settings?.base_delivery_fee_cents ?? 500;
    const freeDeliveryEnabled = (settings?.free_delivery_enabled ?? 1) === 1;
    const freeDeliveryThresholdCents = settings?.free_delivery_threshold_cents ?? 3900;
    const freeDeliveryRemainingCents = freeDeliveryEnabled
      ? Math.max(0, freeDeliveryThresholdCents - selectedTotalCents)
      : 0;

    return {
      items,
      selectedCount,
      selectedTotalCents,
      baseDeliveryFeeCents,
      freeDeliveryEnabled,
      freeDeliveryThresholdCents,
      freeDeliveryRemainingCents,
    };
  }

  async addItem(customerId: number, skuId: number, quantity: number): Promise<CartSummaryDto> {
    if (quantity <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', '购买数量必须大于 0');
    }
    const skus = await this.catalogRepo.findSkusWithProductByIds([skuId]);
    const sku = skus[0];
    if (!sku || sku.is_active !== 1 || sku.product_status !== 'ON_SALE' || sku.product_deleted_at) {
      throw new AppError(404, 'NOT_FOUND', '该商品规格不存在或已下架');
    }

    const existing = await this.cartRepo.findByCustomerAndSku(customerId, skuId);
    const nextQty = (existing?.quantity ?? 0) + quantity;
    await this.riskService.assertCartQuantityAllowed(nextQty, sku.product_name);
    if (nextQty > sku.stock) {
      throw new AppError(409, 'OUT_OF_STOCK', `商品【${sku.product_name} ${sku.spec_name}】库存不足，剩余 ${sku.stock} 件`, {
        skuId: sku.id,
        availableStock: sku.stock,
      });
    }

    await this.cartRepo.upsertItem(customerId, skuId, nextQty, nowIso());
    return this.getCartSummary(customerId);
  }

  async updateItem(
    customerId: number,
    itemId: number,
    input: { quantity?: number; isSelected?: boolean },
  ): Promise<CartSummaryDto> {
    const items = await this.cartRepo.listCartItems(customerId);
    const target = items.find((i) => i.id === itemId);
    if (!target) {
      throw new AppError(404, 'NOT_FOUND', '购物车商品不存在');
    }

    if (input.quantity !== undefined) {
      if (input.quantity <= 0) {
        await this.cartRepo.deleteItem(customerId, itemId);
        return this.getCartSummary(customerId);
      }
      await this.riskService.assertCartQuantityAllowed(input.quantity, target.product_name);
      if (input.quantity > target.stock) {
        throw new AppError(409, 'OUT_OF_STOCK', `库存不足，最多可购 ${target.stock} 件`, {
          skuId: target.sku_id,
          availableStock: target.stock,
        });
      }
    }

    await this.cartRepo.updateItem(customerId, itemId, input, nowIso());
    return this.getCartSummary(customerId);
  }

  async deleteItem(customerId: number, itemId: number): Promise<CartSummaryDto> {
    await this.cartRepo.deleteItem(customerId, itemId);
    return this.getCartSummary(customerId);
  }

  async clearCart(customerId: number): Promise<CartSummaryDto> {
    await this.cartRepo.clearAll(customerId);
    return this.getCartSummary(customerId);
  }
}
