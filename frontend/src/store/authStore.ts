import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User, Role, AuthTokens } from '@types';
import { setAccessToken } from '@services/api';
import { authApi } from '@services/api';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setTokens: (tokens: AuthTokens) => void;
  clearAuth: () => void;
}

interface RegisterData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role?: Role;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      isAuthenticated: false,
      isLoading: true,

      setTokens: ({ accessToken, refreshToken }) => {
        setAccessToken(accessToken);
        set({ accessToken, isAuthenticated: true });
      },

      clearAuth: () => {
        setAccessToken(null);
        set({ user: null, accessToken: null, isAuthenticated: false });
      },

      login: async (email: string, password: string) => {
        const response = await authApi.login({ email, password });
        const { user, accessToken } = response.data.data!;
        get().setTokens({ accessToken, refreshToken: '' });
        set({ user });
      },

      register: async (data: RegisterData) => {
        const response = await authApi.register(data);
        const { user, accessToken } = response.data.data!;
        get().setTokens({ accessToken, refreshToken: '' });
        set({ user });
      },

      logout: async () => {
        try {
          await authApi.logout();
        } finally {
          get().clearAuth();
        }
      },

      refreshUser: async () => {
        const token = get().accessToken;
        if (!token) {
          set({ isLoading: false });
          return;
        }

        try {
          const response = await authApi.getMe();
          set({ user: response.data.data?.user || null, isAuthenticated: true, isLoading: false });
        } catch {
          get().clearAuth();
          set({ isLoading: false });
        }
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        accessToken: state.accessToken,
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.accessToken) {
          setAccessToken(state.accessToken);
        }
        state?.refreshUser();
      },
    }
  )
);