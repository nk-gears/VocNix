<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { tenantAdminNavItems } from '../../layouts/navItems';
import AdminShell from '../../layouts/AdminShell.vue';
import { useEventsStore } from '../../stores/events';

const events = useEventsStore();
const status = ref('');

async function reload() {
  await events.list(status.value || undefined);
}

onMounted(reload);
watch(status, reload);

function statusBadgeClass(s: string) {
  if (s === 'live') return 'badge-live';
  if (s === 'upcoming') return 'badge-upcoming';
  return 'badge-ended';
}
</script>

<template>
  <AdminShell title="Events" subtitle="Upcoming, live, and past events for your organization" :nav-items="tenantAdminNavItems">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
      <div class="tabs">
        <div class="tab" :class="{ active: status === '' }" @click="status = ''">All</div>
        <div class="tab" :class="{ active: status === 'upcoming' }" @click="status = 'upcoming'">Upcoming</div>
        <div class="tab" :class="{ active: status === 'live' }" @click="status = 'live'">Live</div>
        <div class="tab" :class="{ active: status === 'ended' }" @click="status = 'ended'">Ended</div>
      </div>
      <router-link class="btn btn-primary" :to="{ name: 'create-event' }">Create Event</router-link>
    </div>

    <div style="display: flex; flex-direction: column; gap: 12px;">
      <p v-if="events.events.length === 0" class="field-hint">No events yet.</p>
      <router-link
        v-for="event in events.events"
        :key="event.id"
        class="card card-pad"
        style="display: flex; align-items: center; gap: 18px; text-decoration: none; color: inherit;"
        :to="{ name: 'event-detail', params: { id: event.id } }"
      >
        <div style="flex: 1;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <b style="font-size: 15px;">{{ event.title }}</b>
            <span class="badge" :class="statusBadgeClass(event.status)">{{ event.status }}</span>
          </div>
          <div style="font-size: 12.5px; color: var(--muted); margin-top: 3px;">
            {{ event.location ?? 'No location set' }} · {{ event.languageCount }} language{{ event.languageCount === 1 ? '' : 's' }}
          </div>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 12.5px; color: var(--muted);">{{ new Date(event.startsAt).toLocaleString() }}</div>
          <div style="font-size: 12.5px; font-weight: 700; color: var(--primary-700); margin-top: 3px;">Manage →</div>
        </div>
      </router-link>
    </div>
  </AdminShell>
</template>
