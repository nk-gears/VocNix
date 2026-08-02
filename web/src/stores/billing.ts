import { defineStore } from 'pinia';
import { authedFetch } from '../lib/authedFetch';

export interface Invoice {
  id: string;
  amount: number;
  status: string;
  issuedAt: string;
  plan: string | null;
}

export interface BillingMe {
  plan: string;
  status: string;
  cancelAtPeriodEnd: boolean;
  renewsAt: string | null;
}

export interface VoucherCode {
  code: string;
  plan: string;
  durationDays: number;
  amount: number;
  status: string;
}

export interface RevenueSummary {
  totalRevenue: number;
  byPlan: { plan: string; revenue: number; redemptionCount: number }[];
}

interface BillingState {
  organization: BillingMe | null;
  invoices: Invoice[];
  lastGeneratedCode: VoucherCode | null;
  revenueSummary: RevenueSummary | null;
}

export const useBillingStore = defineStore('billing', {
  state: (): BillingState => ({
    organization: null,
    invoices: [],
    lastGeneratedCode: null,
    revenueSummary: null,
  }),

  actions: {
    async getMe() {
      const body = await authedFetch('/billing/me');
      this.organization = body.organization;
      this.invoices = body.invoices;
    },

    async redeem(code: string) {
      const body = await authedFetch('/billing/redeem', { method: 'POST', body: JSON.stringify({ code }) });
      await this.getMe();
      return body;
    },

    async setCancelAtPeriodEnd(cancel: boolean) {
      await authedFetch('/billing/cancel-at-period-end', { method: 'POST', body: JSON.stringify({ cancel }) });
      if (this.organization) this.organization.cancelAtPeriodEnd = cancel;
    },

    async generateCode(input: { plan: string; durationDays: number; amount: number }) {
      const body = await authedFetch('/billing/codes', { method: 'POST', body: JSON.stringify(input) });
      this.lastGeneratedCode = body.code;
      return body.code as VoucherCode;
    },

    async getRevenueSummary() {
      const body = await authedFetch('/billing/revenue-summary');
      this.revenueSummary = body;
    },
  },
});
