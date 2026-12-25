import type { AirShipmentDto, AirShipmentStatus } from '@fresh/shared';
import { AppError } from '../lib/errors';
import { nowIso } from '../lib/time';
import type { AuthenticatedAdmin } from '../middleware/admin-auth';
import { AirShipmentRepository, type AirShipmentRow } from '../repositories/air-shipment.repo';

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

function mapAirShipment(r: AirShipmentRow): AirShipmentDto {
  return {
    id: r.id,
    trackingNo: r.tracking_no,
    phone: r.phone,
    warehouseInAt: r.warehouse_in_at,
    weightKg: r.weight_kg,
    freightCents: r.freight_cents,
    arrivalAt: r.arrival_at,
    status: r.status,
    remark: r.remark,
    createdBy: r.created_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export class AirShipmentService {
  private readonly repo: AirShipmentRepository;

  constructor(db: D1Database) {
    this.repo = new AirShipmentRepository(db);
  }

  async trackByPhone(phone: string): Promise<AirShipmentDto[]> {
    const digits = normalizePhone(phone);
    if (digits.length < 4) {
      throw new AppError(400, 'VALIDATION_ERROR', '请输入正确的手机号（至少 4 位数字）');
    }
    const rows = await this.repo.findByPhoneNormalized(digits);
    return rows.map(mapAirShipment);
  }

  async listForAdmin(params: { keyword?: string; status?: string }): Promise<AirShipmentDto[]> {
    const rows = await this.repo.listForAdmin(params);
    return rows.map(mapAirShipment);
  }

  async create(
    admin: AuthenticatedAdmin,
    input: {
      trackingNo: string;
      phone: string;
      warehouseInAt: string;
      weightKg: string;
      freightCents: number;
      arrivalAt?: string | null;
      status?: AirShipmentStatus;
      remark?: string | null;
    },
  ): Promise<AirShipmentDto> {
    const phoneNormalized = normalizePhone(input.phone);
    if (phoneNormalized.length < 4) {
      throw new AppError(400, 'VALIDATION_ERROR', '请填写有效的客户手机号');
    }
    const arrivalAt = input.arrivalAt?.trim() || null;
    const status: AirShipmentStatus = input.status ?? (arrivalAt ? 'ARRIVED' : 'IN_WAREHOUSE');
    const row = await this.repo.create({
      trackingNo: input.trackingNo.trim(),
      phone: input.phone.trim(),
      phoneNormalized,
      warehouseInAt: input.warehouseInAt.trim(),
      weightKg: input.weightKg.trim(),
      freightCents: Math.max(0, Math.round(input.freightCents)),
      arrivalAt,
      status,
      remark: input.remark?.trim() || null,
      createdBy: admin.displayName,
      now: nowIso(),
    });
    if (!row) throw new AppError(500, 'INTERNAL_ERROR', '录入空运信息失败');
    return mapAirShipment(row);
  }

  async update(
    id: number,
    input: {
      trackingNo: string;
      phone: string;
      warehouseInAt: string;
      weightKg: string;
      freightCents: number;
      arrivalAt?: string | null;
      status?: AirShipmentStatus;
      remark?: string | null;
    },
  ): Promise<AirShipmentDto> {
    const phoneNormalized = normalizePhone(input.phone);
    if (phoneNormalized.length < 4) {
      throw new AppError(400, 'VALIDATION_ERROR', '请填写有效的客户手机号');
    }
    const arrivalAt = input.arrivalAt?.trim() || null;
    const status: AirShipmentStatus = input.status ?? (arrivalAt ? 'ARRIVED' : 'IN_WAREHOUSE');
    const row = await this.repo.update(id, {
      trackingNo: input.trackingNo.trim(),
      phone: input.phone.trim(),
      phoneNormalized,
      warehouseInAt: input.warehouseInAt.trim(),
      weightKg: input.weightKg.trim(),
      freightCents: Math.max(0, Math.round(input.freightCents)),
      arrivalAt,
      status,
      remark: input.remark?.trim() || null,
      now: nowIso(),
    });
    if (!row) throw new AppError(404, 'NOT_FOUND', '空运记录不存在');
    return mapAirShipment(row);
  }

  async delete(id: number): Promise<void> {
    const ok = await this.repo.delete(id);
    if (!ok) throw new AppError(404, 'NOT_FOUND', '空运记录不存在');
  }
}
