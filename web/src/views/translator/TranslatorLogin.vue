<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useTranslatorSessionStore } from '../../stores/translatorSession';

const route = useRoute();
const router = useRouter();
const session = useTranslatorSessionStore();

const password = ref('');
const email = ref('');
const error = ref('');
const loading = ref(false);

async function onSubmit() {
  error.value = '';
  loading.value = true;
  try {
    const token = route.params.token as string;
    await session.login(token, password.value, email.value || undefined);
    router.push({ name: 'translator-broadcast' });
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Login failed.';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="center-wrap" style="padding-top: 20px;">
    <div class="card" style="width: 400px; padding: 34px 32px;">
      <div style="display: flex; flex-direction: column; align-items: center; text-align: center; margin-bottom: 22px;">
        <div class="brand-mark" style="width: 52px; height: 52px; border-radius: 15px; margin-bottom: 16px;">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8"/></svg>
        </div>
        <div style="font-size: 20px; font-weight: 700;">Translator Access</div>
      </div>

      <form style="display: flex; flex-direction: column; gap: 16px;" @submit.prevent="onSubmit">
        <div>
          <label class="field-label">Password</label>
          <input v-model="password" class="input" type="password" placeholder="Enter your translator password" required />
          <p class="field-hint">Sent to you by the event organizer.</p>
        </div>

        <div>
          <label class="field-label">Email <span style="font-weight: 500; color: var(--muted);">(only if required for this room)</span></label>
          <input v-model="email" class="input" type="email" placeholder="you@example.com" />
        </div>

        <p v-if="error" class="field-hint" style="color: var(--danger);">{{ error }}</p>

        <button class="btn btn-primary btn-block btn-lg" style="margin-top: 6px;" :disabled="loading" type="submit">
          {{ loading ? 'Entering…' : 'Enter Room' }}
        </button>
      </form>

      <div style="text-align: center; margin-top: 20px; font-size: 12px; color: var(--muted);">
        Trouble accessing? Contact your event organizer.
      </div>
    </div>
  </div>
</template>
