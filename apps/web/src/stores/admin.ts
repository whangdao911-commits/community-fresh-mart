import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { AdminLoginResponse, AdminUserDto, ApiResponse } from '@fresh/shared';
import { ApiClientError } from '../api/client';

const ADMIN_TOKEN_KEY = 'fresh_mart_admin_token';

export function getAdminToken(): string | null {
  return localStorage.getItem(ADMIN_TOKEN_KEY);
}

export async function adminRequest<T>(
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
  const token = getAdminToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url.toString(), {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || !json || json.code !== 'OK') {
    if (res.status === 401) {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
    }
    throw new ApiClientError(
      json?.message ?? `請求失敗 (${res.status})`,
      json?.code ?? 'INTERNAL_ERROR',
      res.status,
      json?.data ?? null,
    );
  }
  return { data: json.data, meta: json.meta };
}

export const useAdminStore = defineStore('admin', () => {
  const user = ref<AdminUserDto | null>(null);
  const isOwner = computed(() => user.value?.role === 'OWNER');
  const isAuthenticated = computed(() => Boolean(user.value && getAdminToken()));

  async function login(username: string, password: string) {
    const { data } = await adminRequest<AdminLoginResponse>('/api/v1/admin/auth/login', {
      method: 'POST',
      body: { username, password },
    });
    localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
    user.value = data.user;
    return data.user;
  }

  async function fetchMe() {
    if (!getAdminToken()) {
      user.value = null;
      return null;
    }
    try {
      const { data } = await adminRequest<AdminUserDto>('/api/v1/admin/auth/me');
      user.value = data;
      return data;
    } catch {
      user.value = null;
      localStorage.removeItem(ADMIN_TOKEN_KEY);
      return null;
    }
  }

  function logout() {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    user.value = null;
  }

  return {
    user,
    isOwner,
    isAuthenticated,
    login,
    fetchMe,
    logout,
  };
});
