import type { ApiErrorEnvelope, AuthTokensResponse } from '@mylife/shared';
import { useSessionStore } from '../stores/sessionStore';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4000/api/v1';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly requestId?: string;

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

let refreshInFlight: Promise<string | null> | null = null;

export async function refreshSessionSingleFlight(
  fetchImpl: typeof fetch = fetch,
  baseUrl: string = API_BASE_URL,
): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    const store = useSessionStore.getState();
    const rt = store.refreshToken;
    if (!rt) {
      await store.clearSession();
      return null;
    }

    try {
      const res = await fetchImpl(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: rt }),
      });
      if (!res.ok) {
        await store.clearSession();
        return null;
      }
      const data = (await res.json()) as AuthTokensResponse;
      await store.updateTokens(data.accessToken, data.refreshToken, data.user);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  idempotencyKey?: string;
  auth?: boolean;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    body,
    idempotencyKey,
    auth = true,
    fetchImpl = fetch,
    baseUrl = API_BASE_URL,
  } = options;

  const execute = async (token: string | null): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (auth && token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }

    return fetchImpl(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  };

  let res = await execute(useSessionStore.getState().accessToken);

  if (res.status === 401 && auth) {
    const newAccessToken = await refreshSessionSingleFlight(fetchImpl, baseUrl);
    if (newAccessToken) {
      res = await execute(newAccessToken);
    }
  }

  if (!res.ok) {
    let parsedErr: ApiErrorEnvelope['error'] | null = null;
    try {
      const json = (await res.json()) as Partial<ApiErrorEnvelope>;
      parsedErr = json.error ?? null;
    } catch {
      parsedErr = null;
    }
    throw new ApiClientError(
      res.status,
      parsedErr?.code ?? 'INTERNAL_ERROR',
      parsedErr?.message ?? `Request failed with status ${res.status}`,
      parsedErr?.requestId,
    );
  }

  return (await res.json()) as T;
}
