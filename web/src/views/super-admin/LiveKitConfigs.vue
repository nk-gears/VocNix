<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { superAdminNavItems } from '../../layouts/navItems';
import AdminShell from '../../layouts/AdminShell.vue';
import { useLiveKitConfigsStore, type LiveKitConfig } from '../../stores/livekitConfigs';

const configs = useLiveKitConfigsStore();
const error = ref('');
const saving = ref(false);

const showForm = ref(false);
const editingId = ref<string | null>(null);
const form = reactive({ name: '', url: '', apiKey: '', apiSecret: '' });

onMounted(() => configs.list());

function openCreate() {
  editingId.value = null;
  form.name = '';
  form.url = '';
  form.apiKey = '';
  form.apiSecret = '';
  showForm.value = true;
}

function openEdit(config: LiveKitConfig) {
  editingId.value = config.id;
  form.name = config.name;
  form.url = config.url;
  form.apiKey = config.apiKey;
  form.apiSecret = '';
  showForm.value = true;
}

async function onSubmit() {
  error.value = '';
  saving.value = true;
  try {
    if (editingId.value) {
      const patch: Record<string, string> = { name: form.name, url: form.url, apiKey: form.apiKey };
      if (form.apiSecret) patch.apiSecret = form.apiSecret;
      await configs.update(editingId.value, patch);
    } else {
      await configs.create({ name: form.name, url: form.url, apiKey: form.apiKey, apiSecret: form.apiSecret });
    }
    showForm.value = false;
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to save configuration.';
  } finally {
    saving.value = false;
  }
}

async function onSetDefault(id: string) {
  error.value = '';
  try {
    await configs.setDefault(id);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to set default.';
  }
}

async function onDelete(id: string) {
  error.value = '';
  try {
    await configs.remove(id);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to delete configuration.';
  }
}
</script>

<template>
  <AdminShell
    title="LiveKit Services"
    subtitle="Manage self-hosted LiveKit servers and which organizations/events use them"
    :nav-items="superAdminNavItems"
  >
    <div style="display: flex; justify-content: flex-end; margin-bottom: 16px;">
      <button class="btn btn-primary" @click="openCreate">Add LiveKit Server</button>
    </div>

    <p v-if="error" class="field-hint" style="color: var(--danger); margin-bottom: 12px;">{{ error }}</p>

    <div class="card card-pad">
      <table v-if="configs.configs.length > 0" class="table">
        <thead><tr><th>Name</th><th>URL</th><th>API Key</th><th>Default</th><th></th></tr></thead>
        <tbody>
          <tr v-for="config in configs.configs" :key="config.id">
            <td><b>{{ config.name }}</b></td>
            <td>{{ config.url }}</td>
            <td>{{ config.apiKey }}</td>
            <td>
              <span v-if="config.isDefault" class="badge badge-plan">Default</span>
              <button v-else class="btn btn-secondary" style="padding: 4px 10px; font-size: 12.5px;" @click="onSetDefault(config.id)">
                Set as default
              </button>
            </td>
            <td style="display: flex; gap: 8px;">
              <button class="btn btn-secondary" style="padding: 4px 10px; font-size: 12.5px;" @click="openEdit(config)">Edit</button>
              <button
                class="btn btn-danger"
                style="padding: 4px 10px; font-size: 12.5px;"
                :disabled="config.isDefault"
                :title="config.isDefault ? 'Set another server as default before deleting this one' : ''"
                @click="onDelete(config.id)"
              >
                Delete
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-else class="field-hint">No LiveKit servers configured yet.</p>
    </div>

    <div v-if="showForm" class="card card-pad" style="margin-top: 16px; max-width: 480px;">
      <div class="section-title" style="margin-bottom: 14px;">{{ editingId ? 'Edit' : 'Add' }} LiveKit Server</div>

      <label class="field-label">Name</label>
      <input v-model="form.name" class="input" type="text" placeholder="e.g. Primary (US)" />

      <label class="field-label" style="margin-top: 14px;">URL</label>
      <input v-model="form.url" class="input" type="text" placeholder="wss://your-livekit-server.example.com" />

      <label class="field-label" style="margin-top: 14px;">API Key</label>
      <input v-model="form.apiKey" class="input" type="text" />

      <label class="field-label" style="margin-top: 14px;">
        API Secret{{ editingId ? ' (leave blank to keep current)' : '' }}
      </label>
      <input v-model="form.apiSecret" class="input" type="password" />

      <div style="display: flex; gap: 10px; margin-top: 18px;">
        <button class="btn btn-primary" :disabled="saving" @click="onSubmit">{{ saving ? 'Saving…' : 'Save' }}</button>
        <button class="btn btn-secondary" @click="showForm = false">Cancel</button>
      </div>
    </div>
  </AdminShell>
</template>
