<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { API_BASE } from '../../lib/apiBase';

const route = useRoute();
const router = useRouter();

const eventTitle = ref('');
const eventStatus = ref('');
const languages = ref<{ languageCode: string; audienceLinkToken: string }[]>([]);
const selectedToken = ref('');
const error = ref('');

onMounted(async () => {
  const token = route.params.token as string;
  selectedToken.value = token;
  try {
    const res = await fetch(`${API_BASE}/audience/room/${token}`);
    const body = await res.json();
    if (!res.ok) throw new Error(body.error?.message ?? 'Invalid link.');
    eventTitle.value = body.event.title;
    eventStatus.value = body.event.status;
    languages.value = body.availableLanguages;
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Invalid link.';
  }
});

function confirmAndListen() {
  router.push({ name: 'audience-listen', params: { token: selectedToken.value } });
}
</script>

<template>
  <div class="center-wrap" style="padding-top: 16px;">
    <div class="card" style="width: 400px; padding: 30px 28px;">
      <template v-if="error">
        <p class="field-hint" style="color: var(--danger); text-align: center;">{{ error }}</p>
      </template>
      <template v-else>
        <div style="text-align: center; margin-bottom: 22px;">
          <div class="brand-mark" style="width: 48px; height: 48px; border-radius: 14px; margin: 0 auto 14px;">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10v4M6 6v12M10 3v18M14 6v12M18 8v8M22 10v4"/></svg>
          </div>
          <div style="font-size: 18.5px; font-weight: 700;">{{ eventTitle }}</div>
          <span v-if="eventStatus === 'live'" class="badge badge-live" style="margin-top: 10px;"><span class="dot"></span>Live now</span>
        </div>

        <div style="font-size: 13px; font-weight: 700; color: var(--ink); margin-bottom: 10px;">Choose your language</div>

        <div style="display: flex; flex-direction: column; gap: 9px;">
          <label
            v-for="lang in languages"
            :key="lang.audienceLinkToken"
            class="opt"
            :class="{ selected: selectedToken === lang.audienceLinkToken }"
            style="display: flex; align-items: center; justify-content: space-between; padding: 13px 16px; border: 1.5px solid var(--border); border-radius: 13px; cursor: pointer;"
          >
            <span>{{ lang.languageCode }}</span>
            <input type="radio" name="lang" :value="lang.audienceLinkToken" v-model="selectedToken" />
          </label>
        </div>

        <button class="btn btn-primary btn-block btn-lg" style="margin-top: 22px;" @click="confirmAndListen">
          Confirm &amp; Listen
        </button>

        <div style="text-align: center; margin-top: 16px; font-size: 11.5px; color: var(--muted);">
          No sign-up needed · Powered by VocNix
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.opt.selected {
  border-color: var(--primary);
  background: var(--primary-50);
}
</style>
