<script setup lang="ts">
import { ref } from 'vue';
import { useRoomsStore } from '../../stores/rooms';

const props = defineProps<{ roomId: string }>();
const emit = defineEmits<{ cancel: []; assigned: [] }>();

const rooms = useRoomsStore();
const name = ref('');
const email = ref('');
const error = ref('');
const saving = ref(false);
const invite = ref<{ translatorLink: string; translatorPassword?: string } | null>(null);

async function onSubmit() {
  error.value = '';
  saving.value = true;
  try {
    invite.value = await rooms.assignTranslator(props.roomId, { name: name.value, email: email.value });
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to assign translator.';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div style="position: fixed; inset: 0; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 50;">
    <div class="card card-pad" style="max-width: 420px; width: 100%;">
      <template v-if="!invite">
        <p class="section-title" style="margin-bottom: 16px;">Assign Translator</p>

        <label class="field-label" for="translatorName">Name</label>
        <input id="translatorName" v-model="name" class="input" type="text" required />

        <label class="field-label" for="translatorEmail" style="margin-top: 14px;">Email</label>
        <input id="translatorEmail" v-model="email" class="input" type="email" required />

        <p v-if="error" class="field-hint" style="color: var(--danger);">{{ error }}</p>

        <div style="display: flex; gap: 10px; margin-top: 20px; justify-content: flex-end;">
          <button class="btn btn-secondary" @click="emit('cancel')">Cancel</button>
          <button class="btn btn-primary" :disabled="saving" @click="onSubmit">
            {{ saving ? 'Assigning…' : 'Assign' }}
          </button>
        </div>
      </template>

      <template v-else>
        <p class="section-title" style="margin-bottom: 12px;">Translator Assigned</p>
        <p class="field-hint">Share these details with {{ name }} yourself — VocNix doesn't send this by email yet.</p>
        <div class="card" style="padding: 12px; margin-top: 10px; background: var(--primary-50);">
          <div style="font-size: 12.5px; word-break: break-all;"><b>Link:</b> {{ invite.translatorLink }}</div>
          <div v-if="invite.translatorPassword" style="font-size: 12.5px; margin-top: 6px;">
            <b>Password:</b> {{ invite.translatorPassword }}
          </div>
          <div v-else style="font-size: 12.5px; margin-top: 6px; color: var(--muted);">
            This room already has a password from a prior assignment — use "Reset password" if a new one is needed.
          </div>
        </div>
        <div style="display: flex; justify-content: flex-end; margin-top: 16px;">
          <button class="btn btn-primary" @click="emit('assigned')">Done</button>
        </div>
      </template>
    </div>
  </div>
</template>
