function randomDigits(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String(bytes[i] % 10);
  }
  return out;
}

export function generateGuestToken(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

export function generateOrderNo(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `ORD${y}${m}${d}${randomDigits(6)}`;
}

export function generateRefundNo(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `REF${y}${m}${d}${randomDigits(6)}`;
}

export function generatePickupCode(): string {
  // 6 位數字自提碼，避免以 0 開頭方便口頭報碼
  const first = String(1 + (crypto.getRandomValues(new Uint8Array(1))[0] % 9));
  return first + randomDigits(5);
}

export function generateMockPaymentRef(): string {
  return `MOCKPAY-${Date.now()}-${randomDigits(4)}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) {
    diff |= ba[i] ^ bb[i];
  }
  return diff === 0;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = generateGuestToken().slice(0, 16);
  const hex = await sha256Hex(`${salt}:${password}`);
  return `sha256$${salt}$${hex}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'sha256') return false;
  const [, salt, expectedHex] = parts;
  const actualHex = await sha256Hex(`${salt}:${password}`);
  return constantTimeEqual(actualHex, expectedHex);
}
