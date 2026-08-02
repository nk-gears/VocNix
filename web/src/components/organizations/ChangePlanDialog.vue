<script setup lang="ts">
import { ref } from 'vue';

const props = defineProps<{ currentPlan: string }>();
const emit = defineEmits<{ confirm: [plan: string]; cancel: [] }>();

const plan = ref(props.currentPlan);
</script>

<template>
  <div style="position: fixed; inset: 0; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 50;">
    <div class="card card-pad" style="max-width: 380px; width: 100%;">
      <p class="section-title">Change Plan</p>
      <label class="field-label" style="margin-top: 16px;">New plan</label>
      <select v-model="plan" class="input">
        <option value="basic">Basic — 120 min/mo, 1 event, 1 language</option>
        <option value="pro">Pro — 600 min/mo, 5 events, 5 languages</option>
        <option value="enterprise">Enterprise — unlimited</option>
      </select>
      <div style="display: flex; gap: 10px; margin-top: 20px; justify-content: flex-end;">
        <button class="btn btn-secondary" @click="emit('cancel')">Cancel</button>
        <button class="btn btn-primary" @click="emit('confirm', plan)">Change Plan</button>
      </div>
    </div>
  </div>
</template>
