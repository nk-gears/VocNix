import { defineStore } from 'pinia';
import { API_BASE } from '../lib/apiBase';

export interface SessionUser {
  id: string;
  email: string;
  role: 'super_admin' | 'tenant_admin';
  organizationId: string | null;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
}


interface AuthState {
  user: SessionUser | null;
  session: Session | null;
}

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    user: null,
    session: null,
  }),

  getters: {
    isAuthenticated: (state) => Boolean(state.session),
  },

  actions: {
    async signup(payload: {
      organizationName: string;
      adminName: string;
      email: string;
      password: string;
    }) {
      const res = await fetch(`${API_BASE}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error?.message ?? 'Signup failed.');

      this.session = body.session;
      this.user = { ...body.user, organizationId: body.organization?.id ?? null };
    },

    async login(payload: { email: string; password: string }) {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error?.message ?? 'Login failed.');

      this.session = body.session;
      this.user = body.user;
    },

    logout() {
      this.session = null;
      this.user = null;
    },
  },
});
