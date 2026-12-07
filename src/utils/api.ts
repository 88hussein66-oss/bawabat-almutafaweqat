import { sealTransportEnvelope, unsealTransportEnvelope } from './schoolLogic';

// Volatile in-memory transport key only (never persisted to localStorage or sessionStorage)
let volatileGatewayKey: string | null = null;
let gatewayKeyPromise: Promise<string | null> | null = null;

export function setVolatileGatewayKey(key: string | null | undefined): void {
  if (typeof key === 'string' && key.trim().length >= 32) {
    volatileGatewayKey = key.trim();
  }
}

async function resolveGatewayKey(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh && volatileGatewayKey) {
    return volatileGatewayKey;
  }
  if (!forceRefresh && gatewayKeyPromise) {
    return gatewayKeyPromise;
  }
  gatewayKeyPromise = fetch('/api/integrity/status', {
    cache: 'no-store',
    credentials: 'include',
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as { valid?: boolean; gwKey?: string };
      if (data?.valid && typeof data.gwKey === 'string' && data.gwKey.length >= 32) {
        volatileGatewayKey = data.gwKey;
        return volatileGatewayKey;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      gatewayKeyPromise = null;
    });

  return gatewayKeyPromise;
}

export async function apiFetch<T>(
  url: string,
  token: string | null,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const canUseGateway =
    url.startsWith('/api/') &&
    url !== '/api/gw' &&
    url !== '/api/integrity/status' &&
    (method === 'GET' || method === 'POST' || method === 'PATCH' || method === 'DELETE') &&
    (options.body === undefined || typeof options.body === 'string');

  if (canUseGateway) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const gwKey = await resolveGatewayKey(attempt > 0);
      if (!gwKey) break;

      let parsedBody: unknown = undefined;
      if (typeof options.body === 'string' && options.body.length > 0) {
        try {
          parsedBody = JSON.parse(options.body);
        } catch {
          parsedBody = options.body;
        }
      }

      const sealedRequest = sealTransportEnvelope(
        JSON.stringify({
          method,
          path: url,
          body: parsedBody,
        }),
        gwKey
      );

      const headers = new Headers();
      headers.set('Content-Type', 'application/json');
      headers.set('X-Requested-With', 'AbuEdwadBaneen-Client');
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      const res = await fetch('/api/gw', {
        method: 'POST',
        cache: 'no-store',
        headers,
        credentials: 'include',
        body: JSON.stringify({ envelope: sealedRequest }),
        signal: options.signal,
      });

      const text = await res.text();
      let wrapper: Record<string, unknown> = {};
      if (text) {
        try {
          wrapper = JSON.parse(text) as Record<string, unknown>;
        } catch {
          wrapper = { error: text };
        }
      }

      if (res.status === 426 && wrapper.code === 'REKEY_REQUIRED' && attempt === 0) {
        volatileGatewayKey = null;
        continue;
      }

      let data: Record<string, unknown> = wrapper;
      if (typeof wrapper.envelope === 'string') {
        const unsealed = unsealTransportEnvelope(wrapper.envelope, gwKey);
        if (!unsealed) {
          throw new Error('تعذر فك تشفير استجابة الخادم.');
        }
        try {
          data = JSON.parse(unsealed) as Record<string, unknown>;
        } catch {
          data = { error: unsealed };
        }
      }

      if (!res.ok) {
        const message =
          typeof data.error === 'string' ? data.error : 'حدث خطأ أثناء الاتصال بالخادم.';
        const err = new Error(message) as Error & { suggestions?: string[]; code?: string };
        if (Array.isArray(data.suggestions)) {
          err.suggestions = data.suggestions.filter((s): s is string => typeof s === 'string');
        }
        if (typeof data.code === 'string') {
          err.code = data.code;
        }
        throw err;
      }

      return data as T;
    }
  }

  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'AbuEdwadBaneen-Client');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, {
    ...options,
    cache: options.cache ?? 'no-store',
    headers,
    credentials: 'include',
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const message = typeof data.error === 'string' ? data.error : 'حدث خطأ أثناء الاتصال بالخادم.';
    const err = new Error(message) as Error & { suggestions?: string[]; code?: string };
    if (Array.isArray(data.suggestions)) {
      err.suggestions = data.suggestions.filter((s): s is string => typeof s === 'string');
    }
    if (typeof data.code === 'string') {
      err.code = data.code;
    }
    throw err;
  }

  return data as T;
}
