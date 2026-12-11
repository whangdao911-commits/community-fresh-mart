import type { ApiResponse } from '@fresh/shared';

const GUEST_TOKEN_KEY = 'fresh_mart_guest_token';

export function getStoredGuestToken(): string | null {
  return localStorage.getItem(GUEST_TOKEN_KEY);
}

export function setStoredGuestToken(token: string): void {
  localStorage.setItem(GUEST_TOKEN_KEY, token);
}

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly data: unknown;

  constructor(message: string, code: string, status: number, data: unknown = null) {
    super(message);
    this.code = code;
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined | null>;
  } = {},
): Promise<{ data: T; meta?: ApiResponse<T>['meta'] }> {
  const url = new URL(path, window.location.origin);
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const headers: Record<string, string> = {};
  const guestToken = getStoredGuestToken();
  if (guestToken) {
    headers['X-Guest-Token'] = guestToken;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url.toString(), {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const returnedToken = res.headers.get('X-Guest-Token');
  if (returnedToken) {
    setStoredGuestToken(returnedToken);
  }

  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || !json || json.code !== 'OK') {
    throw new ApiClientError(
      json?.message ?? `請求失敗 (${res.status})`,
      json?.code ?? 'INTERNAL_ERROR',
      res.status,
      json?.data ?? null,
    );
  }

  return { data: json.data, meta: json.meta };
}
