<script setup lang="ts">
import { onMounted } from 'vue';
import { tenantAdminNavItems } from '../../layouts/navItems';
import AdminShell from '../../layouts/AdminShell.vue';
import { useTenantStore } from '../../stores/tenant';

const tenant = useTenantStore();

onMounted(() => tenant.getDashboard());
</script>

<template>
  <AdminShell title="Dashboard" :subtitle="tenant.dashboard ? `Welcome back, ${tenant.dashboard.organization.name}` : undefined" :nav-items="tenantAdminNavItems">
    <template v-if="tenant.dashboard">
      <div
        v-if="tenant.dashboard.readOnly.isReadOnly"
        class="card"
        style="padding: 14px 18px; margin-bottom: 16px; display: flex; align-items: center; gap: 12px; border-color: #FCD5D5; background: var(--danger-bg);"
      >
        <div style="font-size: 13.5px;">
          <template v-if="tenant.dashboard.readOnly.reason === 'trial_ended'">
            <b>Your trial has ended.</b>
            <span style="color: var(--muted);"> Upgrade to a paid plan to create new events. Existing data remains fully visible.</span>
          </template>
          <template v-else>
            <b>Your account is suspended.</b>
            <span style="color: var(--muted);"> Contact support to restore full access.</span>
          </template>
        </div>
      </div>

      <div
        v-else-if="tenant.dashboard.usage.warningAt90Percent"
        class="card"
        style="padding: 14px 18px; margin-bottom: 16px; display: flex; align-items: center; gap: 12px; border-color: #FDE9C7; background: var(--warning-bg);"
      >
        <div style="font-size: 13.5px;">
          <b>You're nearing your monthly minute limit.</b>
          <span style="color: var(--muted);"> {{ tenant.dashboard.usage.minutesUsed }} of {{ tenant.dashboard.usage.minutesLimit }} minutes used this billing cycle.</span>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px;">
        <div class="card stat-card">
          <div class="stat-label">Minutes Used</div>
          <div class="stat-value">
            {{ tenant.dashboard.usage.minutesUsed }}
            <span style="font-size: 15px; color: var(--muted); font-weight: 600;">/ {{ tenant.dashboard.usage.minutesLimit ?? '∞' }}</span>
          </div>
          <div v-if="tenant.dashboard.usage.minutesLimit" class="progress-track" style="margin-top: 8px;">
            <div
              class="progress-fill"
              :class="{ warn: tenant.dashboard.usage.warningAt90Percent }"
              :style="{ width: Math.min(100, (tenant.dashboard.usage.minutesUsed / tenant.dashboard.usage.minutesLimit) * 100) + '%' }"
            ></div>
          </div>
        </div>
        <div class="card stat-card">
          <div class="stat-label">Active Events</div>
          <div class="stat-value">
            {{ tenant.dashboard.usage.activeEvents }}
            <span style="font-size: 15px; color: var(--muted); font-weight: 600;">/ {{ tenant.dashboard.usage.eventLimit ?? '∞' }}</span>
          </div>
          <div class="stat-foot">{{ tenant.dashboard.organization.plan }} plan</div>
        </div>
      </div>

      <div class="card card-pad" style="margin-top: 16px;">
        <div class="section-title" style="margin-bottom: 14px;">Event History</div>
        <table v-if="tenant.dashboard.events.length > 0" class="table">
          <thead><tr><th>Event</th><th>Date</th><th>Minutes</th><th>Status</th></tr></thead>
          <tbody>
            <tr v-for="event in tenant.dashboard.events" :key="event.id">
              <td><b>{{ event.title }}</b></td>
              <td>{{ new Date(event.startsAt).toLocaleDateString() }}</td>
              <td>{{ event.minutesConsumed }} min</td>
              <td><span class="badge badge-ended">{{ event.status }}</span></td>
            </tr>
          </tbody>
        </table>
        <p v-else class="field-hint">No events yet — event creation is coming in a future module.</p>
      </div>
    </template>
  </AdminShell>
</template>
