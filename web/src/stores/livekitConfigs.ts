import { defineStore } from 'pinia';
import { API_BASE } from '../lib/apiBase';
import { useAuthStore } from './auth';

export interface LiveKitConfig {
  id: string;
  name: string;
  url: string;
  apiKey: string;
  isDefault: boolean;
}

export interface LiveKitConfigInput {
  name: string;
  url: string;
  apiKey: string;
  apiSecret: string;
}

interface LiveKitConfigsState {
  configs: LiveKitConfig[];
}

async function authedFetch(path: string, options: RequestInit = {}) {
  const auth = useAuthStore();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${auth.session?.accessToken}`,
    ...(options.headers as Record<string, string> | undefined),
  };

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error?.message ?? 'Request failed.');
  return body;
}

export const useLiveKitConfigsStore = defineStore('livekitConfigs', {
  state: (): LiveKitConfigsState => ({
    configs: [],
  }),

  actions: {
    async list() {
      const body = await authedFetch('/livekit-configs');
      this.configs = body.configs;
    },

    async create(input: LiveKitConfigInput) {
      await authedFetch('/livekit-configs', { method: 'POST', body: JSON.stringify(input) });
      await this.list();
    },

    async update(id: string, input: Partial<LiveKitConfigInput>) {
      await authedFetch(`/livekit-configs/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
      await this.list();
    },

    async setDefault(id: string) {
      await authedFetch(`/livekit-configs/${id}/set-default`, { method: 'POST' });
      await this.list();
    },

    async remove(id: string) {
      await authedFetch(`/livekit-configs/${id}`, { method: 'DELETE' });
      await this.list();
    },
  },
});
