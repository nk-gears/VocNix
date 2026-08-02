<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { tenantAdminNavItems } from '../../layouts/navItems';
import AdminShell from '../../layouts/AdminShell.vue';
import { useEventsStore } from '../../stores/events';

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'Tamil' },
  { code: 'hi', label: 'Hindi' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'ja', label: 'Japanese' },
];

const events = useEventsStore();
const router = useRouter();

const title = ref('');
const date = ref('');
const time = ref('10:00');
const location = ref('');
const defaultSpeakerLanguage = ref('en');
const targetLanguages = ref<string[]>([]);
const onlyAssignedTranslatorCanBroadcast = ref(false);
const error = ref('');
const saving = ref(false);

function toggleLanguage(code: string) {
  const idx = targetLanguages.value.indexOf(code);
  if (idx >= 0) targetLanguages.value.splice(idx, 1);
  else targetLanguages.value.push(code);
}

async function onSubmit() {
  error.value = '';
  if (!date.value) {
    error.value = 'Date is required.';
    return;
  }
  saving.value = true;
  try {
    const startsAt = new Date(`${date.value}T${time.value}:00`).toISOString();
    const event = await events.create({
      title: title.value,
      startsAt,
      location: location.value || undefined,
      defaultSpeakerLanguage: defaultSpeakerLanguage.value,
      targetLanguages: targetLanguages.value,
      onlyAssignedTranslatorCanBroadcast: onlyAssignedTranslatorCanBroadcast.value,
    });
    router.push({ name: 'event-detail', params: { id: event.id } });
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to create event.';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AdminShell title="Create New Event" :nav-items="tenantAdminNavItems">
    <form class="card card-pad" style="display: flex; flex-direction: column; gap: 22px; max-width: 780px;" @submit.prevent="onSubmit">
      <div>
        <label class="field-label">Event Name</label>
        <input v-model="title" class="input" placeholder="e.g. Sunday Service — Jul 20" required />
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
        <div>
          <label class="field-label">Date</label>
          <input v-model="date" class="input" type="date" required />
        </div>
        <div>
          <label class="field-label">Time</label>
          <input v-model="time" class="input" type="time" required />
        </div>
      </div>

      <div>
        <label class="field-label">Location <span style="font-weight: 500; color: var(--muted);">(optional)</span></label>
        <input v-model="location" class="input" placeholder="e.g. Main Sanctuary" />
      </div>

      <hr class="divider" />

      <div>
        <label class="field-label">Default Language (Speaker)</label>
        <select v-model="defaultSpeakerLanguage" class="input">
          <option v-for="lang in LANGUAGES" :key="lang.code" :value="lang.code">{{ lang.label }}</option>
        </select>
      </div>

      <div>
        <label class="field-label">Translation Languages</label>
        <p class="field-hint" style="margin-top: -2px; margin-bottom: 10px;">Select the languages you need interpreters for.</p>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
          <label
            v-for="lang in LANGUAGES"
            :key="lang.code"
            class="lang-pill"
            :class="{ selected: targetLanguages.includes(lang.code) }"
            style="display: flex; align-items: center; justify-content: space-between; border: 1.5px solid var(--border); border-radius: 12px; padding: 12px 14px; cursor: pointer;"
          >
            <span>{{ lang.label }}</span>
            <input
              type="checkbox"
              :checked="targetLanguages.includes(lang.code)"
              @change="toggleLanguage(lang.code)"
            />
          </label>
        </div>
      </div>

      <hr class="divider" />

      <div class="card" style="display: flex; align-items: center; justify-content: space-between; padding: 14px 16px; background: var(--primary-50); border-color: var(--primary-100);">
        <div>
          <div style="font-weight: 700; font-size: 13.5px;">Only assigned translator can broadcast</div>
          <div class="field-hint" style="margin-top: 2px;">If off, anyone with the translator link + password can broadcast.</div>
        </div>
        <input v-model="onlyAssignedTranslatorCanBroadcast" type="checkbox" />
      </div>

      <p v-if="error" class="field-hint" style="color: var(--danger);">{{ error }}</p>

      <div style="display: flex; gap: 10px; justify-content: flex-end;">
        <router-link class="btn btn-secondary" :to="{ name: 'events' }">Cancel</router-link>
        <button class="btn btn-primary btn-lg" :disabled="saving" type="submit">
          {{ saving ? 'Creating…' : 'Create Event' }}
        </button>
      </div>
    </form>
  </AdminShell>
</template>

<style scoped>
.lang-pill.selected {
  border-color: var(--primary);
  background: var(--primary-50);
}
</style>
