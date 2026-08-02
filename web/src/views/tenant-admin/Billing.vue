<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { tenantAdminNavItems } from '../../layouts/navItems';
import AdminShell from '../../layouts/AdminShell.vue';
import { useBillingStore } from '../../stores/billing';

const billing = useBillingStore();
const code = ref('');
const error = ref('');
const success = ref('');
const redeeming = ref(false);

onMounted(() => billing.getMe());

async function onRedeem() {
  error.value = '';
  success.value = '';
  redeeming.value = true;
  try {
    await billing.redeem(code.value);
    success.value = 'Code redeemed! Your plan has been updated.';
    code.value = '';
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to redeem code.';
  } finally {
    redeeming.value = false;
  }
}

async function onToggleWontRenew() {
  if (!billing.organization) return;
  await billing.setCancelAtPeriodEnd(!billing.organization.cancelAtPeriodEnd);
}
</script>

<template>
  <AdminShell title="Billing & Subscription" subtitle="Manage your plan and redeem voucher codes" :nav-items="tenantAdminNavItems">
    <template v-if="billing.organization">
      <div class="card card-pad" style="display: flex; align-items: center; gap: 24px; margin-bottom: 22px; flex-wrap: wrap;">
        <div>
          <div class="stat-label">Current Plan</div>
          <div style="font-size: 22px; font-weight: 700; margin-top: 4px; text-transform: capitalize;">{{ billing.organization.plan }}</div>
          <div class="field-hint">
            <template v-if="billing.organization.renewsAt">
              Renews {{ new Date(billing.organization.renewsAt).toLocaleDateString() }}
            </template>
            <template v-else>No active paid period yet.</template>
            <span v-if="billing.organization.cancelAtPeriodEnd"> · Won't auto-renew</span>
          </div>
        </div>
        <button
          v-if="billing.organization.renewsAt"
          class="btn"
          :class="billing.organization.cancelAtPeriodEnd ? 'btn-secondary' : 'btn-danger'"
          style="margin-left: auto;"
          @click="onToggleWontRenew"
        >
          {{ billing.organization.cancelAtPeriodEnd ? 'Resume Auto-Renew' : "Don't Renew" }}
        </button>
      </div>

      <div class="card card-pad" style="margin-bottom: 22px; max-width: 480px;">
        <div class="section-title" style="margin-bottom: 14px;">Redeem a Voucher Code</div>
        <p class="field-hint" style="margin-bottom: 12px;">
          Paid offline? Enter the code you received by email to activate or extend your plan.
        </p>
        <div style="display: flex; gap: 10px;">
          <input v-model="code" class="input" placeholder="e.g. ABC123XY" style="text-transform: uppercase;" />
          <button class="btn btn-primary" :disabled="redeeming || !code" @click="onRedeem">
            {{ redeeming ? 'Redeeming…' : 'Redeem' }}
          </button>
        </div>
        <p v-if="error" class="field-hint" style="color: var(--danger); margin-top: 10px;">{{ error }}</p>
        <p v-if="success" class="field-hint" style="color: var(--success); margin-top: 10px;">{{ success }}</p>
      </div>

      <div class="card card-pad">
        <div class="section-title" style="margin-bottom: 12px;">Invoice History</div>
        <table v-if="billing.invoices.length > 0" class="table">
          <thead><tr><th>Plan</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
          <tbody>
            <tr v-for="inv in billing.invoices" :key="inv.id">
              <td style="text-transform: capitalize;">{{ inv.plan }}</td>
              <td>{{ new Date(inv.issuedAt).toLocaleDateString() }}</td>
              <td>${{ Number(inv.amount).toFixed(2) }}</td>
              <td><span class="badge badge-live"><span class="dot"></span>{{ inv.status }}</span></td>
            </tr>
          </tbody>
        </table>
        <p v-else class="field-hint">No redemptions yet.</p>
      </div>
    </template>
  </AdminShell>
</template>
