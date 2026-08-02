<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { superAdminNavItems } from '../../layouts/navItems';
import AdminShell from '../../layouts/AdminShell.vue';
import { useBillingStore } from '../../stores/billing';

const billing = useBillingStore();

const plan = ref('basic');
const durationDays = ref(30);
const amount = ref(29);
const error = ref('');
const generating = ref(false);

onMounted(() => billing.getRevenueSummary());

async function onGenerate() {
  error.value = '';
  generating.value = true;
  try {
    await billing.generateCode({ plan: plan.value, durationDays: durationDays.value, amount: amount.value });
    await billing.getRevenueSummary();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to generate code.';
  } finally {
    generating.value = false;
  }
}

function copyCode() {
  if (billing.lastGeneratedCode) navigator.clipboard?.writeText(billing.lastGeneratedCode.code);
}
</script>

<template>
  <AdminShell title="Voucher Codes" subtitle="Generate offline-payment redemption codes" :nav-items="superAdminNavItems">
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px;">
      <div class="card card-pad">
        <div class="section-title" style="margin-bottom: 14px;">Generate a Code</div>

        <label class="field-label">Plan</label>
        <select v-model="plan" class="input">
          <option value="basic">Basic</option>
          <option value="pro">Pro</option>
          <option value="enterprise">Enterprise</option>
        </select>

        <label class="field-label" style="margin-top: 14px;">Duration (days)</label>
        <input v-model.number="durationDays" class="input" type="number" min="1" />

        <label class="field-label" style="margin-top: 14px;">Amount ($)</label>
        <input v-model.number="amount" class="input" type="number" min="0" step="0.01" />

        <p v-if="error" class="field-hint" style="color: var(--danger); margin-top: 10px;">{{ error }}</p>

        <button class="btn btn-primary" style="margin-top: 16px;" :disabled="generating" @click="onGenerate">
          {{ generating ? 'Generating…' : 'Generate Code' }}
        </button>

        <div v-if="billing.lastGeneratedCode" class="card" style="margin-top: 16px; padding: 14px; background: var(--primary-50);">
          <div class="field-hint">Send this code to the customer yourself (e.g. by email):</div>
          <div style="display: flex; align-items: center; gap: 8px; margin-top: 6px;">
            <b style="font-size: 18px; letter-spacing: 2px;">{{ billing.lastGeneratedCode.code }}</b>
            <button class="btn btn-secondary" style="padding: 6px 10px;" @click="copyCode">Copy</button>
          </div>
        </div>
      </div>

      <div class="card card-pad">
        <div class="section-title" style="margin-bottom: 14px;">Revenue Summary</div>
        <div v-if="billing.revenueSummary">
          <div class="stat-value" style="margin-bottom: 14px;">${{ billing.revenueSummary.totalRevenue.toFixed(2) }}</div>
          <table v-if="billing.revenueSummary.byPlan.length > 0" class="table">
            <thead><tr><th>Plan</th><th>Redemptions</th><th>Revenue</th></tr></thead>
            <tbody>
              <tr v-for="row in billing.revenueSummary.byPlan" :key="row.plan">
                <td style="text-transform: capitalize;">{{ row.plan }}</td>
                <td>{{ row.redemptionCount }}</td>
                <td>${{ row.revenue.toFixed(2) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-else class="field-hint">No redemptions yet.</p>
        </div>
      </div>
    </div>
  </AdminShell>
</template>
