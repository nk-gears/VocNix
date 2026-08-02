<script setup lang="ts">
import { ref } from 'vue';

const emit = defineEmits<{ confirm: [trialEndsAt: string]; cancel: [] }>();

const date = ref('');

function onConfirm() {
  if (!date.value) return;
  emit('confirm', new Date(`${date.value}T00:00:00Z`).toISOString());
}
</script>

<template>
  <div style="position: fixed; inset: 0; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 50;">
    <div class="card card-pad" style="max-width: 380px; width: 100%;">
      <p class="section-title">Extend Trial</p>
      <label class="field-label" style="margin-top: 16px;">New trial end date</label>
      <input v-model="date" class="input" type="date" />
      <div style="display: flex; gap: 10px; margin-top: 20px; justify-content: flex-end;">
        <button class="btn btn-secondary" @click="emit('cancel')">Cancel</button>
        <button class="btn btn-primary" :disabled="!date" @click="onConfirm">Extend Trial</button>
      </div>
    </div>
  </div>
</template>
