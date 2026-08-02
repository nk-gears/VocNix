import { defineStore } from 'pinia';
import { authedFetch } from '../lib/authedFetch';

export interface OrganizationSummary {
  id: string;
  name: string;
  plan: string;
  status: string;
  trialEndsAt: string | null;
  minutesUsed: number;
  minutesLimit: number | null;
  activeEvents: number;
  eventLimit: number | null;
}

export interface OrganizationDetail {
  id: string;
  name: string;
  plan: string;
  status: string;
  trialEndsAt: string | null;
  livekitConfigId: string | null;
  subscription: { renewsAt: string; minutesLimit: number | null; eventLimit: number | null; languageLimit: number | null } | null;
  usage: { minutesUsed: number; activeEvents: number };
  events: {
    id: string;
    title: string;
    startsAt: string;
    status: string;
    adminPaused: boolean;
    livekitConfigId: string | null;
    minutesConsumed: number;
  }[];
  info: {
    adminContactEmail: string | null;
    signupDate: string;
    segment: string | null;
    billingStatus: string;
    supportTicketCount: number;
  };
}

interface OrganizationsState {
  organizations: OrganizationSummary[];
  total: number;
  current: OrganizationDetail | null;
  impersonatingOrganizationId: string | null;
}

export const useOrganizationsStore = defineStore('organizations', {
  state: (): OrganizationsState => ({
    organizations: [],
    total: 0,
    current: null,
    impersonatingOrganizationId: null,
  }),

  actions: {
    async list(params: { search?: string; status?: string; plan?: string } = {}) {
      const query = new URLSearchParams();
      if (params.search) query.set('search', params.search);
      if (params.status) query.set('status', params.status);
      if (params.plan) query.set('plan', params.plan);

      const body = await authedFetch(`/organizations?${query.toString()}`);
      this.organizations = body.organizations;
      this.total = body.total;
    },

    async getById(id: string) {
      const body = await authedFetch(`/organizations/${id}`);
      this.current = body.organization;
    },

    async suspend(id: string) {
      await authedFetch(`/organizations/${id}/suspend`, { method: 'POST' });
      await this.getById(id);
    },

    async reactivate(id: string) {
      await authedFetch(`/organizations/${id}/reactivate`, { method: 'POST' });
      await this.getById(id);
    },

    async changePlan(id: string, plan: string) {
      await authedFetch(`/organizations/${id}/change-plan`, {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });
      await this.getById(id);
    },

    async extendTrial(id: string, trialEndsAt: string) {
      await authedFetch(`/organizations/${id}/extend-trial`, {
        method: 'POST',
        body: JSON.stringify({ trialEndsAt }),
      });
      await this.getById(id);
    },

    async impersonate(id: string) {
      await authedFetch(`/organizations/${id}/impersonate`, { method: 'POST' });
      this.impersonatingOrganizationId = id;
    },

    async endImpersonation() {
      await authedFetch('/organizations/impersonate/end', { method: 'POST' });
      this.impersonatingOrganizationId = null;
    },

    async pauseEvent(id: string, eventId: string) {
      await authedFetch(`/organizations/${id}/events/${eventId}/pause`, { method: 'POST' });
      await this.getById(id);
    },

    async unpauseEvent(id: string, eventId: string) {
      await authedFetch(`/organizations/${id}/events/${eventId}/unpause`, { method: 'POST' });
      await this.getById(id);
    },

    async setLiveKitConfig(id: string, livekitConfigId: string | null) {
      await authedFetch(`/organizations/${id}/livekit-config`, { method: 'POST', body: JSON.stringify({ livekitConfigId }) });
      await this.getById(id);
    },

    async setEventLiveKitConfig(id: string, eventId: string, livekitConfigId: string | null) {
      await authedFetch(`/organizations/${id}/events/${eventId}/livekit-config`, {
        method: 'POST',
        body: JSON.stringify({ livekitConfigId }),
      });
      await this.getById(id);
    },
  },
});
