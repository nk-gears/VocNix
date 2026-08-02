<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../../stores/auth';

const organizationName = ref('');
const adminName = ref('');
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
    await auth.signup({
      organizationName: organizationName.value,
      adminName: adminName.value,
      email: email.value,
      password: password.value,
    });
    router.push({ name: 'dashboard' });
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Signup failed.';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="center-wrap">
    <form class="card card-pad" style="max-width: 420px; width: 100%" @submit.prevent="onSubmit">
      <p class="section-title" style="margin-bottom: 20px">Start your free trial</p>

      <label class="field-label" for="organizationName">Organization name</label>
      <input id="organizationName" v-model="organizationName" class="input" type="text" required />

      <label class="field-label" for="adminName" style="margin-top: 14px">Your name</label>
      <input id="adminName" v-model="adminName" class="input" type="text" required />

      <label class="field-label" for="email" style="margin-top: 14px">Email</label>
      <input id="email" v-model="email" class="input" type="email" required autocomplete="email" />

      <label class="field-label" for="password" style="margin-top: 14px">Password</label>
      <input
        id="password"
        v-model="password"
        class="input"
        type="password"
        required
        minlength="8"
        autocomplete="new-password"
      />
      <p class="field-hint">At least 8 characters. No credit card required for the 3-day trial.</p>

      <p v-if="error" class="field-hint" style="color: var(--danger)">{{ error }}</p>

      <button class="btn btn-primary btn-block btn-lg" style="margin-top: 20px" :disabled="loading" type="submit">
        {{ loading ? 'Creating account…' : 'Create account' }}
      </button>

      <p class="field-hint" style="text-align: center; margin-top: 16px">
        Already have an account?
        <router-link class="kbd-link" :to="{ name: 'login' }">Log in</router-link>
      </p>
    </form>
  </div>
</template>
