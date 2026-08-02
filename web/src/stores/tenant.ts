import { defineStore } from 'pinia';
import { authedFetch } from '../lib/authedFetch';

export interface DashboardData {
  organization: { id: string; name: string; plan: string; status: string };
  usage: {
    minutesUsed: number;
    minutesLimit: number | null;
    warningAt90Percent: boolean;
    activeEvents: number;
    eventLimit: number | null;
  };
  events: { id: string; title: string; startsAt: string; status: string; minutesConsumed: number }[];
  readOnly: { isReadOnly: boolean; reason: 'trial_ended' | 'suspended' | null };
}

export interface TenantSettings {
  id: string;
  name: string;
  contactEmail: string | null;
  contactPhone: string | null;
  logoUrl: string | null;
  plan: string;
}

interface TenantState {
  dashboard: DashboardData | null;
  settings: TenantSettings | null;
}

export const useTenantStore = defineStore('tenant', {
  state: (): TenantState => ({
    dashboard: null,
    settings: null,
  }),

  actions: {
    async getDashboard() {
      const body = await authedFetch('/tenant/dashboard');
      this.dashboard = body;
    },

    async getSettings() {
      const body = await authedFetch('/tenant/settings');
      this.settings = body.organization;
    },

    async updateSettings(input: { name?: string; contactEmail?: string; contactPhone?: string }) {
      const body = await authedFetch('/tenant/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (this.settings) Object.assign(this.settings, body.organization);
    },

    async uploadLogo(file: File) {
      const formData = new FormData();
      formData.append('logo', file);
      const body = await authedFetch('/tenant/settings/logo', { method: 'POST', body: formData });
      if (this.settings) this.settings.logoUrl = body.organization.logoUrl;
    },
  },
});
