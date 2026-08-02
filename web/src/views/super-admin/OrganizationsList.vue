<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useOrganizationsStore } from '../../stores/organizations';
import AdminShell from '../../layouts/AdminShell.vue';
import { superAdminNavItems } from '../../layouts/navItems';

const orgs = useOrganizationsStore();
const search = ref('');
const status = ref('');
const plan = ref('');
const loading = ref(false);

async function reload() {
  loading.value = true;
  try {
    await orgs.list({ search: search.value || undefined, status: status.value || undefined, plan: plan.value || undefined });
  } finally {
    loading.value = false;
  }
}

onMounted(reload);
watch([search, status, plan], reload);

function statusBadgeClass(s: string) {
  if (s === 'active' || s === 'trial') return 'badge-live';
  if (s === 'suspended') return 'badge-danger';
  if (s === 'read_only') return 'badge-warning';
  return 'badge-ended';
}
</script>

<template>
  <AdminShell title="Organizations" subtitle="Every organization on the platform" :nav-items="superAdminNavItems">
    <div class="card">
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 18px 20px 4px; gap: 10px; flex-wrap: wrap;">
        <div class="section-title">Organizations ({{ orgs.total }})</div>
        <div style="display: flex; gap: 10px;">
          <input v-model="search" class="input" style="width: 220px; padding: 8px 12px; font-size: 13px;" placeholder="Search organizations…" />
          <select v-model="status" class="input" style="padding: 8px 12px; font-size: 13px;">
            <option value="">All statuses</option>
            <option value="trial">Trial</option>
            <option value="active">Active</option>
            <option value="read_only">Read-only</option>
            <option value="suspended">Suspended</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select v-model="plan" class="input" style="padding: 8px 12px; font-size: 13px;">
            <option value="">All plans</option>
            <option value="basic">Basic</option>
            <option value="pro">Pro</option>
            <option value="enterprise">Enterprise</option>
          </select>
        </div>
      </div>
      <div style="overflow-x: auto;">
        <table class="table">
          <thead>
            <tr><th>Organization</th><th>Plan</th><th>Status</th><th>Minutes Used</th><th>Active Events</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-if="!loading && orgs.organizations.length === 0">
              <td colspan="5" style="text-align: center; color: var(--muted); padding: 32px;">No organizations found.</td>
            </tr>
            <tr v-for="org in orgs.organizations" :key="org.id">
              <td><b>{{ org.name }}</b></td>
              <td><span class="badge badge-plan">{{ org.plan }}</span></td>
              <td><span class="badge" :class="statusBadgeClass(org.status)">{{ org.status }}</span></td>
              <td>{{ org.minutesUsed }} / {{ org.minutesLimit ?? '∞' }} min</td>
              <td>{{ org.activeEvents }} / {{ org.eventLimit ?? '∞' }}</td>
              <td>
                <router-link class="btn btn-ghost" style="padding: 7px 12px;" :to="{ name: 'super-admin-organization-detail', params: { id: org.id } }">
                  Manage
                </router-link>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </AdminShell>
</template>
