// Тонкий клієнт для fetch із уніфікованою обробкою помилок.
export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
  status: number;
}
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export async function api<T>(url: string, init?: { method?: string; body?: unknown; signal?: AbortSignal }): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method: init?.method ?? (init?.body ? 'POST' : 'GET'),
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
      body: init?.body ? JSON.stringify(init.body) : undefined,
      signal: init?.signal,
      cache: 'no-store',
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const e = json?.error;
      return { ok: false, error: { code: e?.code ?? 'http', message: e?.message ?? 'Щось пішло не так. Спробуйте ще раз', details: e?.details, status: res.status } };
    }
    return { ok: true, data: json as T };
  } catch (e) {
    if ((e as Error).name === 'AbortError') return { ok: false, error: { code: 'aborted', message: '', status: 0 } };
    return { ok: false, error: { code: 'network', message: 'Немає зʼєднання із сервером. Перевірте інтернет і спробуйте ще раз', status: 0 } };
  }
}
