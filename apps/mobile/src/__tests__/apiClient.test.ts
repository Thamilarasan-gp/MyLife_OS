import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { apiRequest } from '../services/apiClient';
import { useSessionStore } from '../stores/sessionStore';

describe('apiClient single-flight 401 refresh lock (F0.7)', () => {
  beforeEach(async () => {
    await useSessionStore.getState().setSession({
      accessToken: 'expired-access',
      refreshToken: 'refresh-1',
      expiresInSeconds: 900,
      user: {
        id: '507f1f77bcf86cd799439011',
        email: 'arjun@example.com',
        fullName: 'Arjun',
        ianaTimezone: 'Asia/Kolkata',
        currency: 'INR',
        emailVerified: true,
        onboardingCompleted: true,
      },
    });
  });

  it('deduplicates concurrent 401 refreshes into a single /auth/refresh call', async () => {
    let refreshCalls = 0;

    const mockFetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return new Response(
          JSON.stringify({
            accessToken: 'fresh-access',
            refreshToken: 'refresh-2',
            expiresInSeconds: 900,
            user: useSessionStore.getState().user,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (headers.Authorization === 'Bearer expired-access') {
        return new Response(
          JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Expired', requestId: 'r1' } }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response(JSON.stringify({ ok: true, path: url }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as unknown as typeof fetch;

    const [r1, r2] = await Promise.all([
      apiRequest<{ ok: boolean }>('/me', { fetchImpl: mockFetch, baseUrl: 'http://test/api/v1' }),
      apiRequest<{ ok: boolean }>('/me', { fetchImpl: mockFetch, baseUrl: 'http://test/api/v1' }),
    ]);

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(refreshCalls).toBe(1);
    expect(useSessionStore.getState().accessToken).toBe('fresh-access');
    expect(useSessionStore.getState().refreshToken).toBe('refresh-2');
  });

  it('clears session if refresh fails', async () => {
    const mockFetch = jest.fn(async () => {
      return new Response(
        JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Revoked', requestId: 'r2' } }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    await expect(
      apiRequest('/me', { fetchImpl: mockFetch, baseUrl: 'http://test/api/v1' }),
    ).rejects.toThrow('Revoked');

    expect(useSessionStore.getState().accessToken).toBeNull();
    expect(useSessionStore.getState().refreshToken).toBeNull();
  });
});
