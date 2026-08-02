<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { tenantAdminNavItems } from '../../layouts/navItems';
import AdminShell from '../../layouts/AdminShell.vue';
import { useTenantStore } from '../../stores/tenant';

const tenant = useTenantStore();

const name = ref('');
const contactEmail = ref('');
const contactPhone = ref('');
const saving = ref(false);
const error = ref('');
const saved = ref(false);

const logoFile = ref<File | null>(null);
const uploadingLogo = ref(false);
const logoError = ref('');

const canSetLogo = computed(() => tenant.settings?.plan === 'pro' || tenant.settings?.plan === 'enterprise');

onMounted(async () => {
  await tenant.getSettings();
  if (tenant.settings) {
    name.value = tenant.settings.name;
    contactEmail.value = tenant.settings.contactEmail ?? '';
    contactPhone.value = tenant.settings.contactPhone ?? '';
  }
});

async function onSave() {
  error.value = '';
  saved.value = false;
  saving.value = true;
  try {
    await tenant.updateSettings({ name: name.value, contactEmail: contactEmail.value, contactPhone: contactPhone.value });
    saved.value = true;
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to save.';
  } finally {
    saving.value = false;
  }
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  logoFile.value = input.files?.[0] ?? null;
}

async function onUploadLogo() {
  if (!logoFile.value) return;
  logoError.value = '';
  uploadingLogo.value = true;
  try {
    await tenant.uploadLogo(logoFile.value);
    logoFile.value = null;
  } catch (err) {
    logoError.value = err instanceof Error ? err.message : 'Upload failed.';
  } finally {
    uploadingLogo.value = false;
  }
}
</script>

<template>
  <AdminShell title="Organization Settings" subtitle="Manage your organization's profile" :nav-items="tenantAdminNavItems">
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; max-width: 900px;">
      <form class="card card-pad" @submit.prevent="onSave">
        <p class="section-title" style="margin-bottom: 16px;">Organization Profile</p>

        <label class="field-label" for="name">Organization name</label>
        <input id="name" v-model="name" class="input" type="text" required />

        <label class="field-label" for="contactEmail" style="margin-top: 14px;">Contact email</label>
        <input id="contactEmail" v-model="contactEmail" class="input" type="email" />

        <label class="field-label" for="contactPhone" style="margin-top: 14px;">Contact phone</label>
        <input id="contactPhone" v-model="contactPhone" class="input" type="tel" />

        <p v-if="error" class="field-hint" style="color: var(--danger);">{{ error }}</p>
        <p v-if="saved" class="field-hint" style="color: var(--success);">Saved.</p>

        <button class="btn btn-primary" style="margin-top: 16px;" :disabled="saving" type="submit">
          {{ saving ? 'Saving…' : 'Save Changes' }}
        </button>
      </form>

      <div class="card card-pad">
        <p class="section-title" style="margin-bottom: 16px;">Organization Logo</p>

        <template v-if="canSetLogo">
          <img v-if="tenant.settings?.logoUrl" :src="tenant.settings.logoUrl" alt="Organization logo" style="max-width: 160px; max-height: 80px; margin-bottom: 12px; display: block;" />
          <input type="file" accept="image/png,image/jpeg,image/svg+xml" @change="onFileChange" />
          <p v-if="logoError" class="field-hint" style="color: var(--danger);">{{ logoError }}</p>
          <button class="btn btn-secondary" style="margin-top: 12px;" :disabled="!logoFile || uploadingLogo" @click="onUploadLogo">
            {{ uploadingLogo ? 'Uploading…' : 'Upload Logo' }}
          </button>
        </template>
        <template v-else>
          <p class="field-hint">Custom logo branding is available on the Pro and Enterprise plans.</p>
          <span class="badge badge-plan" style="margin-top: 8px; display: inline-flex;">Upgrade to unlock</span>
        </template>
      </div>
    </div>
  </AdminShell>
</template>
