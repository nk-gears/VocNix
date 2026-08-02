<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import RoomCard from '../../components/rooms/RoomCard.vue';
import { tenantAdminNavItems } from '../../layouts/navItems';
import AdminShell from '../../layouts/AdminShell.vue';
import { useEventsStore } from '../../stores/events';
import { useRoomsStore } from '../../stores/rooms';

const route = useRoute();
const events = useEventsStore();
const rooms = useRoomsStore();
const id = computed(() => route.params.id as string);
const error = ref('');
const ending = ref(false);

async function load() {
  await Promise.all([events.getById(id.value), rooms.list(id.value)]);
}

onMounted(load);
watch(id, load);

async function onEndEvent() {
  error.value = '';
  ending.value = true;
  try {
    await events.end(id.value);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to end event.';
  } finally {
    ending.value = false;
  }
}
</script>

<template>
  <AdminShell :title="events.current?.title ?? 'Event'" :nav-items="tenantAdminNavItems">
    <template v-if="events.current">
      <div style="display: flex; gap: 10px; margin-bottom: 18px;">
        <button
          v-if="events.current.status !== 'ended'"
          class="btn btn-danger"
          :disabled="ending"
          @click="onEndEvent"
        >
          {{ ending ? 'Ending…' : 'End Event' }}
        </button>
      </div>

      <p v-if="error" class="field-hint" style="color: var(--danger); margin-bottom: 12px;">{{ error }}</p>

      <div
        v-if="events.current.adminPaused"
        class="card card-pad"
        style="margin-bottom: 16px; background: var(--danger); color: #fff;"
      >
        <b>Paused by Administrator</b> — this event has been paused by VocNix support. Translators and audience members cannot join until it is resumed. Contact support for details.
      </div>

      <div class="card card-pad" style="margin-bottom: 16px;">
        <div class="section-title" style="margin-bottom: 14px;">Event Info</div>
        <div style="display: flex; flex-wrap: wrap; gap: 24px; font-size: 13.5px;">
          <div><span style="color: var(--muted);">Status</span> <span class="badge badge-live" style="margin-left: 6px;">{{ events.current.status }}</span></div>
          <div><span style="color: var(--muted);">Date</span> <b>{{ new Date(events.current.startsAt).toLocaleString() }}</b></div>
          <div><span style="color: var(--muted);">Location</span> <b>{{ events.current.location ?? '—' }}</b></div>
          <div><span style="color: var(--muted);">Default speaker language</span> <b>{{ events.current.defaultSpeakerLanguage }}</b></div>
          <div><span style="color: var(--muted);">Only assigned translator can broadcast</span> <b>{{ events.current.onlyAssignedTranslatorCanBroadcast ? 'Yes' : 'No' }}</b></div>
        </div>
      </div>

      <div class="section-title" style="margin-bottom: 12px;">Language Rooms</div>
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <RoomCard v-for="room in rooms.rooms" :key="room.id" :room="room" />
      </div>
    </template>
  </AdminShell>
</template>
