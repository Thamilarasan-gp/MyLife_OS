import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import type { AuthTokensResponse } from '@mylife/shared';

const ACCESS_TOKEN_KEY = 'mylife_access_token';
const REFRESH_TOKEN_KEY = 'mylife_refresh_token';

export type SessionUser = AuthTokensResponse['user'];

interface SessionState {
  accessToken: string | null;
  refreshToken: string | null;
  user: SessionUser | null;
  isHydrated: boolean;
  hydrate: () => Promise<void>;
  setSession: (payload: AuthTokensResponse) => Promise<void>;
  updateTokens: (accessToken: string, refreshToken: string, user?: SessionUser) => Promise<void>;
  setUser: (user: SessionUser) => void;
  clearSession: () => Promise<void>;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  accessToken: null,
  refreshToken: null,
  user: null,
  isHydrated: false,

  hydrate: async () => {
    try {
      const [accessToken, refreshToken] = await Promise.all([
        SecureStore.getItemAsync(ACCESS_TOKEN_KEY),
        SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
      ]);
      set({ accessToken, refreshToken, isHydrated: true });
    } catch {
      set({ accessToken: null, refreshToken: null, isHydrated: true });
    }
  },

  setSession: async (payload) => {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_TOKEN_KEY, payload.accessToken),
      SecureStore.setItemAsync(REFRESH_TOKEN_KEY, payload.refreshToken),
    ]);
    set({
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
      user: payload.user,
      isHydrated: true,
    });
  },

  updateTokens: async (accessToken, refreshToken, user) => {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken),
      SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken),
    ]);
    set({
      accessToken,
      refreshToken,
      user: user ?? get().user,
    });
  },

  setUser: (user) => set({ user }),

  clearSession: async () => {
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
    ]);
    set({ accessToken: null, refreshToken: null, user: null });
  },
}));
