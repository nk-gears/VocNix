<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../../stores/auth';

const email = ref('');
const password = ref('');
const error = ref('');
const loading = ref(false);

const auth = useAuthStore();
const router = useRouter();

async function onSubmit() {
  error.value = '';
  loading.value = true;
  try {
    await auth.login({ email: email.value, password: password.value });
    router.push(auth.user?.role === 'super_admin' ? { name: 'super-admin-organizations' } : { name: 'dashboard' });
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Login failed.';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="center-wrap">
    <form class="card card-pad" style="max-width: 400px; width: 100%" @submit.prevent="onSubmit">
      <p class="section-title" style="margin-bottom: 20px">Log in to VocNix</p>

      <label class="field-label" for="email">Email</label>
      <input id="email" v-model="email" class="input" type="email" required autocomplete="email" />

      <label class="field-label" for="password" style="margin-top: 14px">Password</label>
      <input
        id="password"
        v-model="password"
        class="input"
        type="password"
        required
        autocomplete="current-password"
      />

      <p v-if="error" class="field-hint" style="color: var(--danger)">{{ error }}</p>

      <button class="btn btn-primary btn-block btn-lg" style="margin-top: 20px" :disabled="loading" type="submit">
        {{ loading ? 'Logging in…' : 'Log in' }}
      </button>

      <p class="field-hint" style="text-align: center; margin-top: 16px">
        New organization?
        <router-link class="kbd-link" :to="{ name: 'signup' }">Sign up</router-link>
      </p>
    </form>
  </div>
</template>
