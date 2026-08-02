<script setup lang="ts">
defineProps<{ mode: 'suspend' | 'reactivate' }>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();
</script>

<template>
  <div style="position: fixed; inset: 0; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 50;">
    <div class="card card-pad" style="max-width: 420px; width: 100%;">
      <p class="section-title">{{ mode === 'suspend' ? 'Suspend Organization' : 'Reactivate Organization' }}</p>
      <p class="field-hint" style="margin-top: 8px;">
        <template v-if="mode === 'suspend'">
          This will immediately end any live broadcast sessions and prevent this
          organization's Tenant Admin from creating events or starting new
          broadcasts until reactivated.
        </template>
        <template v-else>
          This will restore the organization's prior status and normal function.
        </template>
      </p>
      <div style="display: flex; gap: 10px; margin-top: 20px; justify-content: flex-end;">
        <button class="btn btn-secondary" @click="emit('cancel')">Cancel</button>
        <button :class="mode === 'suspend' ? 'btn btn-danger' : 'btn btn-primary'" @click="emit('confirm')">
          {{ mode === 'suspend' ? 'Suspend Organization' : 'Reactivate' }}
        </button>
      </div>
    </div>
  </div>
</template>
