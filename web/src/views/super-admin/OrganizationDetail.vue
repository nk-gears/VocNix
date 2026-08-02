<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import ChangePlanDialog from '../../components/organizations/ChangePlanDialog.vue';
import ExtendTrialDialog from '../../components/organizations/ExtendTrialDialog.vue';
import SuspendDialog from '../../components/organizations/SuspendDialog.vue';
import AdminShell from '../../layouts/AdminShell.vue';
import { superAdminNavItems } from '../../layouts/navItems';
import { useLiveKitConfigsStore } from '../../stores/livekitConfigs';
import { useOrganizationsStore } from '../../stores/organizations';

const route = useRoute();
const router = useRouter();
const orgs = useOrganizationsStore();
const livekitConfigs = useLiveKitConfigsStore();

const id = computed(() => route.params.id as string);
const error = ref('');

const showSuspendDialog = ref(false);
const showChangePlanDialog = ref(false);
const showExtendTrialDialog = ref(false);

const canExtendTrial = computed(() => orgs.current?.status === 'trial' || orgs.current?.status === 'read_only');

async function reload() {
  await Promise.all([orgs.getById(id.value), livekitConfigs.list()]);
}

onMounted(reload);

function onOrgLiveKitConfigChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  handle(() => orgs.setLiveKitConfig(id.value, value || null));
}

function onEventLiveKitConfigChange(eventId: string, event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  handle(() => orgs.setEventLiveKitConfig(id.value, eventId, value || null));
}

async function handle(action: () => Promise<void>) {
  error.value = '';
  try {
    await action();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Action failed.';
  }
}

async function onImpersonate() {
  await handle(() => orgs.impersonate(id.value));
  router.push({ name: 'dashboard' });
}

async function toggleEventPause(eventId: string, adminPaused: boolean) {
  await handle(() => (adminPaused ? orgs.unpauseEvent(id.value, eventId) : orgs.pauseEvent(id.value, eventId)));
}
</script>

<template>
  <AdminShell :title="orgs.current?.name ?? 'Organization'" subtitle="Super Admin organization detail" :nav-items="superAdminNavItems">
    <template v-if="orgs.current">
      <div style="display: flex; gap: 10px; margin-bottom: 18px; flex-wrap: wrap;">
        <button class="btn btn-primary" @click="onImpersonate">Impersonate Tenant Admin</button>
        <button class="btn btn-secondary" :disabled="!canExtendTrial" @click="showExtendTrialDialog = true">Extend Trial</button>
        <button class="btn btn-secondary" @click="showChangePlanDialog = true">Change Plan</button>
        <button
          class="btn btn-danger"
          style="margin-left: auto;"
          @click="showSuspendDialog = true"
        >
          {{ orgs.current.status === 'suspended' ? 'Reactivate' : 'Suspend Organization' }}
        </button>
      </div>

      <p v-if="error" class="field-hint" style="color: var(--danger); margin-bottom: 12px;">{{ error }}</p>

      <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px;">
        <div class="card stat-card">
          <div class="stat-label">Current Plan</div>
          <div class="stat-value" style="display: flex; align-items: center; gap: 10px;">
            {{ orgs.current.plan }} <span class="badge badge-plan">{{ orgs.current.status }}</span>
          </div>
          <div class="stat-foot" v-if="orgs.current.subscription">Renews {{ new Date(orgs.current.subscription.renewsAt).toLocaleDateString() }}</div>
        </div>
        <div class="card stat-card">
          <div class="stat-label">Minutes Used</div>
          <div class="stat-value">
            {{ orgs.current.usage.minutesUsed }}
            <span style="font-size: 15px; color: var(--muted); font-weight: 600;">/ {{ orgs.current.subscription?.minutesLimit ?? '∞' }}</span>
          </div>
        </div>
        <div class="card stat-card">
          <div class="stat-label">Active Events</div>
          <div class="stat-value">
            {{ orgs.current.usage.activeEvents }}
            <span style="font-size: 15px; color: var(--muted); font-weight: 600;">/ {{ orgs.current.subscription?.eventLimit ?? '∞' }}</span>
          </div>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: 1.4fr 1fr; gap: 16px; margin-top: 16px;">
        <div class="card card-pad">
          <div class="section-title" style="margin-bottom: 14px;">Event History</div>
          <table v-if="orgs.current.events.length > 0" class="table">
            <thead><tr><th>Event</th><th>Date</th><th>Minutes</th><th>Status</th><th>LiveKit Server</th><th></th></tr></thead>
            <tbody>
              <tr v-for="event in orgs.current.events" :key="event.id">
                <td><b>{{ event.title }}</b></td>
                <td>{{ new Date(event.startsAt).toLocaleDateString() }}</td>
                <td>{{ event.minutesConsumed }} min</td>
                <td>
                  <span class="badge badge-ended">{{ event.status }}</span>
                  <span v-if="event.adminPaused" class="badge" style="background: var(--danger); color: #fff; margin-left: 6px;">Paused</span>
                </td>
                <td>
                  <select
                    class="input"
                    style="padding: 4px 8px; font-size: 12.5px;"
                    :value="event.livekitConfigId ?? ''"
                    @change="onEventLiveKitConfigChange(event.id, $event)"
                  >
                    <option value="">Use organization's server</option>
                    <option v-for="c in livekitConfigs.configs" :key="c.id" :value="c.id">
                      {{ c.name }}{{ c.isDefault ? ' (platform default)' : '' }}
                    </option>
                  </select>
                </td>
                <td>
                  <button
                    class="btn btn-secondary"
                    style="padding: 4px 10px; font-size: 12.5px;"
                    @click="toggleEventPause(event.id, event.adminPaused)"
                  >
                    {{ event.adminPaused ? 'Resume' : 'Pause' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
          <p v-else class="field-hint">No events yet for this organization.</p>
        </div>
        <div class="card card-pad">
          <div class="section-title" style="margin-bottom: 14px;">Organization Info</div>
          <div style="display: flex; flex-direction: column; gap: 14px; font-size: 13.5px;">
            <div style="display: flex; justify-content: space-between;"><span style="color: var(--muted);">Signed up</span><b>{{ new Date(orgs.current.info.signupDate).toLocaleDateString() }}</b></div>
            <div style="display: flex; justify-content: space-between;"><span style="color: var(--muted);">Segment</span><b>{{ orgs.current.info.segment ?? '—' }}</b></div>
            <div style="display: flex; justify-content: space-between;"><span style="color: var(--muted);">Billing status</span><b>{{ orgs.current.info.billingStatus }}</b></div>
            <div style="display: flex; justify-content: space-between;"><span style="color: var(--muted);">Support tickets</span><b>{{ orgs.current.info.supportTicketCount }} open</b></div>
          </div>

          <div class="section-title" style="margin: 18px 0 10px;">LiveKit Server</div>
          <select
            class="input"
            :value="orgs.current.livekitConfigId ?? ''"
            @change="onOrgLiveKitConfigChange"
          >
            <option value="">Use platform default</option>
            <option v-for="c in livekitConfigs.configs" :key="c.id" :value="c.id">
              {{ c.name }}{{ c.isDefault ? ' (platform default)' : '' }}
            </option>
          </select>
          <p class="field-hint" style="margin-top: 6px;">
            Individual events can still override this — see the Event History table.
          </p>
        </div>
      </div>
    </template>

    <SuspendDialog
      v-if="showSuspendDialog"
      :mode="orgs.current?.status === 'suspended' ? 'reactivate' : 'suspend'"
      @cancel="showSuspendDialog = false"
      @confirm="handle(async () => { await (orgs.current?.status === 'suspended' ? orgs.reactivate(id) : orgs.suspend(id)); showSuspendDialog = false; })"
    />

    <ChangePlanDialog
      v-if="showChangePlanDialog && orgs.current"
      :current-plan="orgs.current.plan"
      @cancel="showChangePlanDialog = false"
      @confirm="(plan) => handle(async () => { await orgs.changePlan(id, plan); showChangePlanDialog = false; })"
    />

    <ExtendTrialDialog
      v-if="showExtendTrialDialog"
      @cancel="showExtendTrialDialog = false"
      @confirm="(trialEndsAt) => handle(async () => { await orgs.extendTrial(id, trialEndsAt); showExtendTrialDialog = false; })"
    />
  </AdminShell>
</template>
