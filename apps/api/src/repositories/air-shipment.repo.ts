import type { AirShipmentStatus } from '@fresh/shared';

export interface AirShipmentRow {
  id: number;
  tracking_no: string;
  phone: string;
  phone_normalized: string;
  warehouse_in_at: string;
  weight_kg: string;
  freight_cents: number;
  arrival_at: string | null;
  status: AirShipmentStatus;
  remark: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export class AirShipmentRepository {
  private static tableEnsured = false;

  constructor(private readonly db: D1Database) {}

  async ensureTable(): Promise<void> {
    if (AirShipmentRepository.tableEnsured) return;
    await this.db.batch([
      this.db.prepare(`
        CREATE TABLE IF NOT EXISTS air_shipments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          tracking_no TEXT NOT NULL,
          phone TEXT NOT NULL,
          phone_normalized TEXT NOT NULL,
          warehouse_in_at TEXT NOT NULL,
          weight_kg TEXT NOT NULL,
          freight_cents INTEGER NOT NULL DEFAULT 0 CHECK (freight_cents >= 0),
          arrival_at TEXT,
          status TEXT NOT NULL DEFAULT 'IN_WAREHOUSE' CHECK (status IN ('IN_WAREHOUSE', 'IN_TRANSIT', 'ARRIVED', 'DELIVERED')),
          remark TEXT,
          created_by TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `),
      this.db.prepare('CREATE INDEX IF NOT EXISTS idx_air_shipments_phone ON air_shipments(phone_normalized, created_at DESC)'),
      this.db.prepare('CREATE INDEX IF NOT EXISTS idx_air_shipments_tracking ON air_shipments(tracking_no)'),
    ]);
    AirShipmentRepository.tableEnsured = true;
  }

  async listForAdmin(params: { keyword?: string; status?: string; limit?: number }): Promise<AirShipmentRow[]> {
    await this.ensureTable();
    const conditions: string[] = [];
    const bindings: unknown[] = [];

    if (params.status && params.status !== 'ALL') {
      conditions.push('status = ?');
      bindings.push(params.status);
    }
    if (params.keyword?.trim()) {
      const kw = params.keyword.trim();
      const digits = kw.replace(/\D/g, '');
      if (digits.length >= 3) {
        conditions.push('(tracking_no LIKE ? OR phone LIKE ? OR phone_normalized LIKE ?)');
        bindings.push(`%${kw}%`, `%${kw}%`, `%${digits}%`);
      } else {
        conditions.push('(tracking_no LIKE ? OR phone LIKE ?)');
        bindings.push(`%${kw}%`, `%${kw}%`);
      }
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = Math.min(200, Math.max(1, params.limit ?? 100));
    const res = await this.db
      .prepare(`SELECT * FROM air_shipments ${whereSql} ORDER BY id DESC LIMIT ?`)
      .bind(...bindings, limit)
      .all<AirShipmentRow>();
    return res.results;
  }

  async findByPhoneNormalized(digits: string): Promise<AirShipmentRow[]> {
    await this.ensureTable();
    // 精准匹配标准化手机号；若双方其一含国际区号且号码 >= 7 位，也支持后段一致匹配
    const res = await this.db
      .prepare(
        `SELECT * FROM air_shipments
         WHERE phone_normalized = ?
            OR (length(?) >= 7 AND length(phone_normalized) >= 7 AND (
              substr(phone_normalized, -length(?)) = ?
              OR substr(?, -length(phone_normalized)) = phone_normalized
            ))
         ORDER BY id DESC
         LIMIT 50`,
      )
      .bind(digits, digits, digits, digits, digits)
      .all<AirShipmentRow>();
    return res.results;
  }

  async create(input: {
    trackingNo: string;
    phone: string;
    phoneNormalized: string;
    warehouseInAt: string;
    weightKg: string;
    freightCents: number;
    arrivalAt: string | null;
    status: AirShipmentStatus;
    remark: string | null;
    createdBy: string;
    now: string;
  }): Promise<AirShipmentRow | null> {
    await this.ensureTable();
    return this.db
      .prepare(
        `INSERT INTO air_shipments (
           tracking_no, phone, phone_normalized, warehouse_in_at, weight_kg,
           freight_cents, arrival_at, status, remark, created_by, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      )
      .bind(
        input.trackingNo,
        input.phone,
        input.phoneNormalized,
        input.warehouseInAt,
        input.weightKg,
        input.freightCents,
        input.arrivalAt,
        input.status,
        input.remark,
        input.createdBy,
        input.now,
        input.now,
      )
      .first<AirShipmentRow>();
  }

  async update(
    id: number,
    input: {
      trackingNo: string;
      phone: string;
      phoneNormalized: string;
      warehouseInAt: string;
      weightKg: string;
      freightCents: number;
      arrivalAt: string | null;
      status: AirShipmentStatus;
      remark: string | null;
      now: string;
    },
  ): Promise<AirShipmentRow | null> {
    await this.ensureTable();
    return this.db
      .prepare(
        `UPDATE air_shipments
         SET tracking_no = ?, phone = ?, phone_normalized = ?, warehouse_in_at = ?,
             weight_kg = ?, freight_cents = ?, arrival_at = ?, status = ?, remark = ?, updated_at = ?
         WHERE id = ? RETURNING *`,
      )
      .bind(
        input.trackingNo,
        input.phone,
        input.phoneNormalized,
        input.warehouseInAt,
        input.weightKg,
        input.freightCents,
        input.arrivalAt,
        input.status,
        input.remark,
        input.now,
        id,
      )
      .first<AirShipmentRow>();
  }

  async delete(id: number): Promise<boolean> {
    await this.ensureTable();
    const res = await this.db.prepare('DELETE FROM air_shipments WHERE id = ?').bind(id).run();
    return (res.meta.changes ?? 0) > 0;
  }
}
