<script setup lang="ts">
import { ref, watch } from 'vue';
import { toQrDataUrl } from '../../lib/qrcode';
import { useRoomsStore, type Room } from '../../stores/rooms';
import AssignTranslatorDialog from './AssignTranslatorDialog.vue';

const props = defineProps<{ room: Room }>();

const rooms = useRoomsStore();
const qrDataUrl = ref('');
const revealedPassword = ref('');
const error = ref('');
const showAssignDialog = ref(false);

async function renderQr() {
  qrDataUrl.value = await toQrDataUrl(props.room.audienceLink);
}
watch(() => props.room.audienceLink, renderQr, { immediate: true });

async function onRegenerateLink() {
  error.value = '';
  try {
    await rooms.regenerateAudienceLink(props.room.id);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to regenerate link.';
  }
}

async function onResetPassword() {
  error.value = '';
  try {
    revealedPassword.value = await rooms.resetTranslatorPassword(props.room.id);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to reset password.';
  }
}

function copy(text: string) {
  navigator.clipboard?.writeText(text);
}
</script>

<template>
  <div class="card card-pad">
    <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 14px;">
      <b style="font-size: 15px;">{{ room.languageCode }}</b>
      <span class="badge badge-ended">{{ room.status }}</span>
      <span v-if="room.translator" style="font-size: 12.5px; color: var(--muted); margin-left: auto;">
        Assigned: {{ room.translator.name }} ({{ room.translator.email }})
      </span>
      <button class="btn btn-ghost" style="margin-left: auto; padding: 4px 10px; font-size: 12px;" @click="showAssignDialog = true">
        {{ room.translator ? 'Reassign translator' : 'Assign translator' }}
      </button>
    </div>

    <p v-if="error" class="field-hint" style="color: var(--danger); margin-bottom: 10px;">{{ error }}</p>
    <p v-if="revealedPassword" class="field-hint" style="color: var(--success); margin-bottom: 10px;">
      New translator password (shown once): <b>{{ revealedPassword }}</b>
    </p>

    <div style="display: grid; grid-template-columns: 1fr 1fr 96px; gap: 16px; align-items: center;">
      <div>
        <div class="field-label" style="margin-bottom: 5px;">Translator Link</div>
        <div style="display: flex; gap: 8px;">
          <input class="input" style="font-size: 12.5px;" readonly :value="room.translatorLink" />
          <button class="btn btn-secondary" style="padding: 9px;" @click="copy(room.translatorLink)">Copy</button>
        </div>
        <button class="btn btn-ghost" style="padding: 0; margin-top: 6px; font-size: 12px;" @click="onResetPassword">Reset password</button>
      </div>
      <div>
        <div class="field-label" style="margin-bottom: 5px;">Audience Link</div>
        <div style="display: flex; gap: 8px;">
          <input class="input" style="font-size: 12.5px;" readonly :value="room.audienceLink" />
          <button class="btn btn-secondary" style="padding: 9px;" @click="copy(room.audienceLink)">Copy</button>
        </div>
        <button class="btn btn-ghost" style="padding: 0; margin-top: 6px; font-size: 12px;" @click="onRegenerateLink">Regenerate link</button>
      </div>
      <img v-if="qrDataUrl" :src="qrDataUrl" alt="Audience QR code" width="96" height="96" style="border-radius: 10px;" />
    </div>

    <AssignTranslatorDialog
      v-if="showAssignDialog"
      :room-id="room.id"
      @cancel="showAssignDialog = false"
      @assigned="showAssignDialog = false"
    />
  </div>
</template>
